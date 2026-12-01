//! Score remaining candidates without an order-based tie break.

use std::collections::BTreeMap;

use mokly_model::element_map::FNV1A_OFFSET_BASIS;

use crate::alignment::ElementMatch;
use crate::identities::unique;
use crate::regions::RegionPair;
use crate::rows::Row;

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

pub(super) fn guesses(
    pair: &RegionPair<'_>,
    results: &[ElementMatch],
    used: &[bool],
) -> impl Iterator<Item = Guess> + use<> {
    let mut available = BTreeMap::<_, Vec<_>>::new();
    for row in &pair.later {
        if used.get(row.number) == Some(&false)
            && let Some(tag) = row.signature.tag_and_namespace()
        {
            available.entry(tag).or_default().push(row);
        }
    }
    let proposed = pair.earlier.iter().filter_map(|earlier| {
        if results.get(earlier.number) != Some(&ElementMatch::Changed) {
            return None;
        }
        let candidates = available.get(&earlier.signature.tag_and_namespace()?)?;
        let parent = earlier
            .parent
            .and_then(|parent| results.get(parent))
            .and_then(|result| result.certain_element());
        let guess = best(*earlier, candidates, parent)?;
        Some((guess.later, guess))
    });
    unique(proposed).into_values().flatten()
}

fn best(earlier: Row<'_>, candidates: &[&Row<'_>], parent: Option<usize>) -> Option<Guess> {
    let mut best: Option<Guess> = None;
    let mut runner_up = 0;
    for later in candidates {
        let score = score(earlier, **later, parent);
        if let Some(previous) = &best {
            if score <= previous.score {
                runner_up = runner_up.max(score);
                continue;
            }
            runner_up = previous.score;
        }
        best = Some(Guess {
            earlier: earlier.number,
            later: later.number,
            score,
        });
    }
    best.filter(|guess| guess.score >= MINIMUM && guess.score - runner_up >= LEAD)
}

fn score(earlier: Row<'_>, later: Row<'_>, parent: Option<usize>) -> u8 {
    let old = earlier.signature;
    let new = later.signature;
    let id = old.id().is_some_and(|id| new.id() == Some(id));
    let text = old.text != FNV1A_OFFSET_BASIS && old.text == new.text;
    let class = old
        .class
        .is_some_and(|class| !class.is_empty() && new.class == Some(class));
    let parent = parent.is_some() && parent == later.parent;
    TAG_AND_NAMESPACE
        + u8::from(id) * ID
        + u8::from(text) * TEXT
        + u8::from(class) * CLASS
        + u8::from(parent) * PARENT
}
