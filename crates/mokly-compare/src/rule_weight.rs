//! Count every owned rule string and vector without counting shared ancestry twice.
//!
//! A rule's route and identity can be shared with other rules and views. Each rule still
//! pays for the complete allocation of both, so the charge stays an upper bound.

use std::mem;

use mokly_css::attribution::{MatchProof, RuleIdentity, RuleObservation, SelectorProof};
use mokly_css::selector_evidence::SelectorOutcome;

pub(crate) fn rules(rules: &Vec<RuleObservation>) -> usize {
    rules.capacity() * mem::size_of::<RuleObservation>()
        + rules
            .iter()
            .map(|rule| {
                arc(rule.stylesheet.len())
                    + arc(mem::size_of::<RuleIdentity>())
                    + identity(&rule.identity)
                    + rule.selectors.capacity() * mem::size_of::<SelectorProof>()
                    + rule
                        .selectors
                        .iter()
                        .map(|selector| {
                            let bytes = selector.selector.capacity();
                            if let SelectorOutcome::Matched(matches) = &selector.outcome {
                                bytes
                                    + matches.capacity() * mem::size_of::<MatchProof>()
                                    + matches
                                        .iter()
                                        .map(|proof| {
                                            proof.trusted_owner.as_ref().map_or(0, String::capacity)
                                        })
                                        .sum::<usize>()
                            } else {
                                bytes
                            }
                        })
                        .sum::<usize>()
            })
            .sum::<usize>()
}

fn identity(identity: &RuleIdentity) -> usize {
    [&identity.0, &identity.1]
        .into_iter()
        .flatten()
        .map(|(selectors, declarations)| {
            selectors.capacity() * mem::size_of::<String>()
                + selectors.iter().map(String::capacity).sum::<usize>()
                + declarations.capacity()
        })
        .sum()
}

/// The bytes that an `Arc` requests for a value of `bytes`: the strong and the weak count,
/// the value, and the padding to the alignment of the counts.
fn arc(bytes: usize) -> usize {
    (2 * mem::size_of::<usize>() + bytes).next_multiple_of(mem::align_of::<usize>())
}
