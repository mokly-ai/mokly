//! Rule proof is joined across bundles before nested ownership and wire reduction.

use std::sync::Arc;

use mokly_model::evidence::{EvidenceOwner, RuleStatus};

use crate::attribution::{MatchProof, PageObservation, RuleObservation, SelectorProof, attribute};
use crate::match_tree::Containment;
use crate::observation;
use crate::selector_evidence::SelectorOutcome;

fn proof(stylesheet: &str, selector: &str, regions: &[(&str, bool)]) -> RuleObservation {
    RuleObservation {
        stylesheet: stylesheet.into(),
        identity: Arc::new((
            Some((vec![selector.into()], "color:red".into())),
            Some((vec![selector.into()], "color:blue".into())),
        )),
        selectors: vec![SelectorProof {
            selector: selector.into(),
            outcome: SelectorOutcome::Matched(vec![MatchProof {
                inputs: None,
                regions: regions
                    .iter()
                    .map(|(path, root)| Containment {
                        instance: None,
                        path: (*path).into(),
                        root: *root,
                    })
                    .collect(),
                trusted_owner: None,
            }]),
        }],
    }
}

#[test]
fn copies_across_bundles_share_own_page_proof_but_keep_their_public_paths() {
    let pages = [
        PageObservation {
            component: Some("card".into()),
            rules: vec![proof("static/card.css", ".card", &[("card", true)])],
        },
        PageObservation {
            component: None,
            rules: vec![proof("static/home.css", ".card", &[("card", false)])],
        },
    ];
    let result = attribute(pages.iter());
    assert_eq!(
        result.changed_components.into_iter().collect::<Vec<_>>(),
        ["card"]
    );
    assert_eq!(result.pages[1][0].stylesheet, "static/home.css");
    assert_eq!(
        result.pages[1][0].owner,
        EvidenceOwner::Component {
            path: "card".into()
        }
    );
}

#[test]
fn unfiltered_nested_matches_take_parent_proof_without_a_fixed_point() {
    let pages = [
        PageObservation {
            component: Some("x".into()),
            rules: vec![proof("static/x.css", ".hit", &[("x", true), ("y", false)])],
        },
        PageObservation {
            component: Some("y".into()),
            rules: vec![proof("static/y.css", ".hit", &[("y", true), ("z", false)])],
        },
        PageObservation {
            component: Some("z".into()),
            rules: vec![proof("static/z.css", ".hit", &[("z", true)])],
        },
    ];
    let result = attribute(pages.iter());
    assert_eq!(
        result.changed_components.into_iter().collect::<Vec<_>>(),
        ["z"]
    );
    assert_eq!(result.pages[0][0].owner, EvidenceOwner::Entry);
    assert_eq!(
        result.pages[1][0].owner,
        EvidenceOwner::Component { path: "z".into() }
    );
    assert_eq!(result.component_pages.into_iter().collect::<Vec<_>>(), [2]);
}

#[test]
fn unresolved_rules_coexist_with_component_rules_and_exclusions_are_single_records() {
    let mut missing = proof("static/unused.css", ".none", &[]);
    missing.selectors[0].outcome = SelectorOutcome::Matched(Vec::new());
    let mut unresolved = proof("static/card.css", "body", &[]);
    unresolved.selectors[0].outcome = SelectorOutcome::Unresolved;
    let pages = [PageObservation {
        component: Some("card".into()),
        rules: vec![
            proof("static/card.css", ".card", &[("card", true)]),
            unresolved,
            missing.clone(),
            missing,
        ],
    }];
    let result = attribute(pages.iter());
    assert_eq!(result.pages[0].len(), 3);
    assert_eq!(
        result.pages[0]
            .iter()
            .filter(|rule| rule.status == RuleStatus::Excluded)
            .count(),
        1
    );
    assert!(result.pages[0].iter().any(|rule| rule.status == RuleStatus::Unresolved && rule.owner == EvidenceOwner::Entry));
}

#[test]
fn a_nested_self_instance_never_takes_its_own_component_proof() {
    let pages = [PageObservation {
        component: Some("card".into()),
        rules: vec![proof(
            "static/card.css",
            ".card",
            &[("card", true), ("card", false)],
        )],
    }];
    assert!(attribute(pages.iter()).changed_components.contains("card"));
}

#[test]
fn the_innermost_changed_component_owns_a_nested_match() {
    let pages = [
        PageObservation {
            component: Some("outer".into()),
            rules: vec![proof("static/x.css", ".hit", &[("outer", true)])],
        },
        PageObservation {
            component: Some("inner".into()),
            rules: vec![proof("static/x.css", ".hit", &[("inner", true)])],
        },
        PageObservation {
            component: None,
            rules: vec![proof(
                "static/x.css",
                ".hit",
                &[("outer", false), ("inner", false)],
            )],
        },
    ];
    let result = attribute(pages.iter());
    assert_eq!(result.changed_components.len(), 2);
    assert_eq!(result.pages[2].len(), 1);
    assert_eq!(
        result.pages[2][0].owner,
        EvidenceOwner::Component {
            path: "inner".into()
        }
    );
}

#[test]
fn owned_and_unowned_copies_share_nested_proof_and_one_record_reducer() {
    let owned = |route: &str, owner: &str, regions: &[(&str, bool)]| {
        let mut rule = proof(route, ".hit", regions);
        let SelectorOutcome::Matched(matches) = &mut rule.selectors[0].outcome else {
            panic!("expected a resolved selector");
        };
        matches[0].trusted_owner = Some(owner.into());
        rule
    };
    let mut missing = proof("document", ".missing", &[]);
    missing.selectors[0].outcome = SelectorOutcome::Matched(Vec::new());
    let mut unresolved = proof("document", ".hit", &[]);
    unresolved.selectors[0].outcome = SelectorOutcome::Unresolved;
    let pages = [
        PageObservation {
            component: Some("parent".into()),
            rules: vec![owned(
                "parent",
                "parent",
                &[("parent", true), ("child", false)],
            )],
        },
        PageObservation {
            component: Some("child".into()),
            rules: vec![owned("child", "child", &[("child", true)])],
        },
        PageObservation {
            component: None,
            rules: vec![proof(
                "static/linked.css",
                ".hit",
                &[("parent", false), ("child", false)],
            )],
        },
        PageObservation {
            component: None,
            rules: vec![
                missing.clone(),
                missing,
                unresolved,
                owned("document", "parent", &[("parent", false)]),
            ],
        },
    ];
    let pages = pages.map(|mut page| {
        page.rules = observation::merge(page.rules);
        page
    });
    let result = attribute(pages.iter());
    assert_eq!(result.component_pages.into_iter().collect::<Vec<_>>(), [1]);
    for rules in &result.pages[..3] {
        assert_eq!(rules.len(), 1);
        assert_eq!(
            rules[0].owner,
            EvidenceOwner::Component {
                path: "child".into()
            }
        );
    }
    assert_eq!(result.pages[3].len(), 2);
    assert_eq!(result.pages[3][0].status, RuleStatus::Matched);
    assert_eq!(
        result.pages[3][0].owner,
        EvidenceOwner::Component {
            path: "parent".into()
        }
    );
    assert_eq!(result.pages[3][1].status, RuleStatus::Unresolved);
    assert_eq!(result.pages[3][1].owner, EvidenceOwner::Entry);
}
