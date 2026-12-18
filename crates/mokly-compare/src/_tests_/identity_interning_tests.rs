//! Equal rules of different views of one comparison share one identity allocation.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_css::attribution::{self, RuleObservation};
use mokly_css::containment::ContainmentPath;
use mokly_css::document_readers::DocumentReaders;
use mokly_css::match_tree::{Containment, MatchElement, MatchTree};
use mokly_css::rule_collection::collect;
use mokly_css::rule_matching::match_document;
use mokly_css::rules::diff;
use mokly_model::evidence::EvidenceOwner;

use super::IdentityInterner;

/// Observe the changed `.hit` rule of the shared theme on one view. The view holds one `.hit`
/// paragraph in the root region of `component`.
fn observe(component: &str) -> Vec<RuleObservation> {
    let tree = MatchTree {
        elements: vec![MatchElement {
            name: "p".into(),
            namespace: "http://www.w3.org/1999/xhtml".into(),
            attributes: BTreeMap::from([("class".into(), "hit".into())]),
            parent: None,
            children: Vec::new(),
            text: true,
            regions: ContainmentPath::default().with_region(Containment {
                instance: None,
                path: component.into(),
                root: true,
            }),
            input_regions: ContainmentPath::default(),
            owner: EvidenceOwner::Entry,
            ignored: false,
        }],
    };
    let matching = match_document(
        &diff(&collect(b".hit{color:red}"), &collect(b".hit{color:blue}")),
        Some(&tree),
        Some(&tree),
        &DocumentReaders::default(),
    );
    attribution::observe("static/theme.css", &matching, Some(&tree), Some(&tree))
}

#[test]
fn two_views_of_one_changed_rule_share_one_identity() {
    let identities = IdentityInterner::default();
    let mut views = [observe("card"), observe("badge")];
    for rules in &mut views {
        identities.intern(rules);
    }
    let [card, badge] = &views;
    assert_eq!(card.len(), 1);
    assert_eq!(badge.len(), 1);
    let side = |declarations: &str| Some((vec![".hit".to_owned()], declarations.to_owned()));
    assert_eq!(*card[0].identity, (side("color:red"), side("color:blue")));
    assert!(
        Arc::ptr_eq(&card[0].identity, &badge[0].identity),
        "the two views hold two copies of one identity"
    );
}
