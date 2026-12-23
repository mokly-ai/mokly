//! One wire-record reduction shared by owned, ownerless, and linked CSS.

use std::collections::BTreeMap;

use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};
use mokly_model::review_order::rule_key;

use crate::attribution::{OwnPageMatches, PageObservation};
use crate::attribution_membership;
use crate::selector_evidence::SelectorOutcome;

pub(crate) fn reduce(
    pages: &[&PageObservation],
    changed: &OwnPageMatches,
    unfiltered: &OwnPageMatches,
) -> Vec<Vec<RuleEvidence>> {
    pages
        .iter()
        .map(|page| {
            let mut sheets = BTreeMap::new();
            for rule in &page.rules {
                let records = sheets
                    .entry(rule.stylesheet.as_ref())
                    .or_insert_with(BTreeMap::new);
                let changed = changed.get(&rule.identity);
                let unfiltered = unfiltered.get(&rule.identity);
                for selector in &rule.selectors {
                    let text = selector.selector.as_str();
                    match &selector.outcome {
                        SelectorOutcome::Unresolved => {
                            records.insert(
                                (text, None, rule.identity.as_ref()),
                                RuleStatus::Unresolved,
                            );
                        }
                        SelectorOutcome::Matched(matches) => {
                            for matched in matches {
                                let owner =
                                    attribution_membership::owner(matched, changed, unfiltered);
                                records
                                    .entry((text, owner, rule.identity.as_ref()))
                                    .or_insert(RuleStatus::Matched);
                            }
                        }
                    }
                }
            }
            let mut records = Vec::new();
            for (stylesheet, outcomes) in sheets {
                if outcomes.is_empty() {
                    records.push(RuleEvidence {
                        stylesheet: stylesheet.to_owned(),
                        selector: String::new(),
                        status: RuleStatus::Excluded,
                        owner: EvidenceOwner::Entry,
                    });
                }
                records.extend(outcomes.into_iter().map(|((selector, owner, _), status)| {
                    RuleEvidence {
                        stylesheet: stylesheet.to_owned(),
                        selector: selector.to_owned(),
                        status,
                        owner: owner.map_or(EvidenceOwner::Entry, |path| {
                            EvidenceOwner::Component { path }
                        }),
                    }
                }));
            }
            records.sort_by(|left, right| rule_key(left).cmp(&rule_key(right)));
            records.dedup();
            records
        })
        .collect()
}
