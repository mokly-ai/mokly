//! Score remaining candidates without an order-based tie break.

use mokly_model::element_map_memory::BudgetTree;

use crate::alignment::ElementMatch;
use crate::candidate_index::{CandidateIndex, Facts, SUBSET_COUNT};
use crate::regions::RegionPair;
use crate::strings::StringId;
use crate::work::{AlignError, Work};

const TAG_AND_NAMESPACE: u8 = 30;
const ID: u8 = 25;
const TEXT: u8 = 20;
const CLASS: u8 = 15;
const PARENT: u8 = 10;
const MINIMUM: u8 = 45;
const LEAD: u8 = 15;

pub(super) struct Guess {
    pub(super) earlier: usize,
    pub(super) later: usize,
    pub(super) score: u8,
}

#[derive(Default)]
pub(super) struct BestScores {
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
    pair: &RegionPair,
    results: &[ElementMatch],
    used: &[bool],
    work: &mut Work,
) -> Result<impl Iterator<Item = Guess> + use<>, AlignError> {
    let mut available = None;
    let mut claims = BudgetTree::<usize, BestScores, 8, 40>::new(&work.memory);
    work.charge(pair.earlier.len())?;
    for earlier in &pair.earlier {
        if results[earlier.number] != ElementMatch::Changed {
            continue;
        }
        let tag = earlier.signature.tag_and_namespace();
        let parent = earlier
            .parent
            .and_then(|parent| results[parent].certain_element());
        let index = match &available {
            Some(index) => index,
            None => available.insert(CandidateIndex::new(&pair.later, used, work)?),
        };
        let facts = Facts::new(earlier, parent);
        if let Some(guess) = best(earlier.number, tag, facts, index, work)? {
            work.lookup(claims.len() + 1)?;
            claims
                .get_or_insert_with(guess.later, BestScores::default)?
                .consider(guess);
        }
    }
    work.charge(claims.len())?;
    Ok(claims
        .into_entries()
        .filter_map(|(_, scores)| scores.qualified()))
}

fn best(
    earlier: usize,
    tag: (StringId, u8),
    facts: Facts,
    index: &CandidateIndex<'_>,
    work: &mut Work,
) -> Result<Option<Guess>, AlignError> {
    let mut positions = [0; 2 * SUBSET_COUNT];
    let mut len = 0;
    for subset in facts.subsets() {
        for position in index
            .first_two(subset, (tag, facts.select(subset)), work)?
            .into_iter()
            .flatten()
        {
            positions[len] = position;
            len += 1;
        }
    }
    let positions = &mut positions[..len];
    work.sort(len)?;
    positions.sort_unstable();
    work.charge(len)?;
    let mut scores = BestScores::default();
    for repeated in positions.chunk_by(|left, right| left == right) {
        let later = &index.rows[repeated[0]];
        work.score()?;
        let score = score(facts, Facts::new(later, later.parent));
        scores.consider(Guess {
            earlier,
            later: later.number,
            score,
        });
    }
    Ok(scores.qualified())
}

fn score(earlier: Facts, later: Facts) -> u8 {
    TAG_AND_NAMESPACE
        + agreement(earlier.id, later.id) * ID
        + agreement(earlier.text, later.text) * TEXT
        + agreement(earlier.class, later.class) * CLASS
        + agreement(earlier.parent, later.parent) * PARENT
}

fn agreement<T: Eq>(earlier: Option<T>, later: Option<T>) -> u8 {
    u8::from(earlier.is_some() && earlier == later)
}
