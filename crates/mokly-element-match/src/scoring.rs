//! Score remaining candidates without an order-based tie break.

use std::collections::BTreeMap;
use std::iter;

use crate::alignment::ElementMatch;
use crate::regions::RegionPair;
use crate::rows::Row;

const TAG_AND_NAMESPACE: u8 = 30;
const ID: u8 = 25;
const TEXT: u8 = 20;
const CLASS: u8 = 15;
const PARENT: u8 = 10;
const MINIMUM: u8 = 45;
const LEAD: u8 = 15;

const ID_BIT: usize = 1;
const TEXT_BIT: usize = 2;
const CLASS_BIT: usize = 4;
const PARENT_BIT: usize = 8;
const SUBSET_COUNT: usize = 16;

pub(super) struct Guess {
    pub(super) earlier: usize,
    pub(super) later: usize,
    pub(super) score: u8,
}

#[derive(Default)]
struct BestScores {
    first: Option<Guess>,
    second: u8,
}

impl BestScores {
    fn consider(&mut self, guess: Guess) {
        if let Some(first) = &self.first {
            if guess.score <= first.score {
                self.second = self.second.max(guess.score);
                return;
            }
            self.second = first.score;
        }
        self.first = Some(guess);
    }

    fn qualified(self) -> Option<Guess> {
        self.first
            .filter(|guess| guess.score >= MINIMUM && guess.score - self.second >= LEAD)
    }
}

pub(super) fn guesses(
    pair: &RegionPair<'_>,
    results: &[ElementMatch],
    used: &[bool],
) -> (impl Iterator<Item = Guess> + use<>, usize) {
    let mut available = None;
    let mut score_count = 0;
    let proposed = pair.earlier.iter().filter_map(|earlier| {
        if results.get(earlier.number) != Some(&ElementMatch::Changed) {
            return None;
        }
        let tag = earlier.signature.tag_and_namespace()?;
        let parent = earlier
            .parent
            .and_then(|parent| results.get(parent))
            .and_then(|result| result.certain_element());
        let index = available.get_or_insert_with(|| CandidateIndex::new(&pair.later, used));
        let facts = Facts::new(earlier, parent);
        best(earlier.number, tag, facts, index, &mut score_count)
    });
    let mut claims: BTreeMap<_, BestScores> = BTreeMap::new();
    for guess in proposed {
        claims.entry(guess.later).or_default().consider(guess);
    }
    let guesses = claims.into_values().filter_map(BestScores::qualified);
    (guesses, score_count)
}

fn best(
    earlier: usize,
    tag: (&str, u8),
    facts: Facts<'_>,
    index: &CandidateIndex<'_, '_>,
    score_count: &mut usize,
) -> Option<Guess> {
    let mut positions = [0; 2 * SUBSET_COUNT];
    let mut len = 0;
    for subset in facts.subsets() {
        for position in index.first_two(subset, (Some(tag), facts.select(subset))) {
            positions[len] = position;
            len += 1;
        }
    }
    let positions = &mut positions[..len];
    positions.sort_unstable();
    let mut scores = BestScores::default();
    for repeated in positions.chunk_by(|left, right| left == right) {
        let later = &index.rows[repeated[0]];
        *score_count += 1;
        let score = facts.score(Facts::new(later, later.parent));
        scores.consider(Guess {
            earlier,
            later: later.number,
            score,
        });
    }
    scores.qualified()
}

#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
struct Facts<'a> {
    id: Option<&'a str>,
    text: Option<u32>,
    class: Option<&'a str>,
    parent: Option<usize>,
}

impl<'a> Facts<'a> {
    fn new(row: &Row<'a>, parent: Option<usize>) -> Self {
        Self {
            id: row.signature.id(),
            text: row.signature.text(),
            class: row.signature.class.filter(|class| !class.is_empty()),
            parent,
        }
    }

    fn subsets(self) -> impl Iterator<Item = usize> {
        let mask = usize::from(self.id.is_some())
            | (usize::from(self.text.is_some()) * TEXT_BIT)
            | (usize::from(self.class.is_some()) * CLASS_BIT)
            | (usize::from(self.parent.is_some()) * PARENT_BIT);
        iter::successors(Some(mask), move |subset| {
            subset.checked_sub(1).map(|previous| previous & mask)
        })
    }

    fn select(self, subset: usize) -> Self {
        Self {
            id: self.id.filter(|_| subset & ID_BIT != 0),
            text: self.text.filter(|_| subset & TEXT_BIT != 0),
            class: self.class.filter(|_| subset & CLASS_BIT != 0),
            parent: self.parent.filter(|_| subset & PARENT_BIT != 0),
        }
    }

    fn score(self, later: Self) -> u8 {
        TAG_AND_NAMESPACE
            + agreement(self.id, later.id) * ID
            + agreement(self.text, later.text) * TEXT
            + agreement(self.class, later.class) * CLASS
            + agreement(self.parent, later.parent) * PARENT
    }
}

fn agreement<T: Eq>(earlier: Option<T>, later: Option<T>) -> u8 {
    u8::from(earlier.is_some() && earlier == later)
}

type CandidateKey<'a> = (Option<(&'a str, u8)>, Facts<'a>);

fn key<'a>(row: &Row<'a>, subset: usize) -> CandidateKey<'a> {
    (
        row.signature.tag_and_namespace(),
        Facts::new(row, row.parent).select(subset),
    )
}

/// Each fact subset has one sorted array of row positions, grouped by tag,
/// namespace, and the values of the selected facts.
struct CandidateIndex<'rows, 'map> {
    rows: &'rows [Row<'map>],
    by_subset: [Vec<usize>; SUBSET_COUNT],
}

impl<'rows, 'map> CandidateIndex<'rows, 'map> {
    fn new(rows: &'rows [Row<'map>], used: &[bool]) -> Self {
        let mut by_subset: [Vec<usize>; SUBSET_COUNT] = std::array::from_fn(|_| Vec::new());
        for (position, row) in rows.iter().enumerate() {
            if used.get(row.number) == Some(&false) && row.signature.tag_and_namespace().is_some() {
                for subset in Facts::new(row, row.parent).subsets() {
                    by_subset[subset].push(position);
                }
            }
        }
        for (subset, positions) in by_subset.iter_mut().enumerate() {
            let key_at = |position| key(&rows[position], subset);
            positions.sort_unstable_by_key(|&position| (key_at(position), position));
            let mut last = None;
            let mut copies = 0;
            positions.retain(|&position| {
                let current = key_at(position);
                if last != Some(current) {
                    last = Some(current);
                    copies = 0;
                }
                copies += 1;
                copies <= 2
            });
        }
        Self { rows, by_subset }
    }

    /// A top-two row must appear among the first two rows for the subset of
    /// facts it actually shares. Any earlier rows in that group would have
    /// at least its score and would precede it in the original scan.
    fn first_two(&self, subset: usize, wanted: CandidateKey<'_>) -> impl Iterator<Item = usize> {
        let positions = &self.by_subset[subset];
        let key_at = move |position| key(&self.rows[position], subset);
        let start = positions.partition_point(|&position| key_at(position) < wanted);
        positions[start..]
            .iter()
            .copied()
            .take(2)
            .take_while(move |&position| key_at(position) == wanted)
    }
}
