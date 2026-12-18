//! Union proof from repeated changed rules and embedded document contexts before reduction.

use std::collections::BTreeMap;
use std::sync::Arc;

use crate::attribution::{MatchProof, RuleIdentity, RuleObservation};
use crate::selector_evidence::SelectorSet;

/// Equal changed tuples share proof while each delivered stylesheet keeps its own records.
pub fn merge(observations: Vec<RuleObservation>) -> Vec<RuleObservation> {
    let mut groups = BTreeMap::<(Arc<str>, Arc<RuleIdentity>), SelectorSet<MatchProof>>::new();
    for observation in observations {
        let selectors = groups
            .entry((observation.stylesheet, observation.identity))
            .or_default();
        for proof in observation.selectors {
            selectors.insert(proof);
        }
    }
    groups
        .into_iter()
        .map(|((stylesheet, identity), selectors)| {
            let mut selectors = selectors.into_vec();
            selectors.sort_by(|left, right| left.selector.cmp(&right.selector));
            RuleObservation {
                stylesheet,
                identity,
                selectors,
            }
        })
        .collect()
}
