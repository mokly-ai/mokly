//! Observations keep only the selectors and the rules that can give a record.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};

use crate::attribution::{self, OwnPageMatches, PageObservation, RuleIdentity, RuleObservation};
use crate::containment::ContainmentPath;
use crate::match_tree::{Containment, MatchElement, MatchTree};
use crate::observation;
use crate::rule_collection::collect;
use crate::rule_matching::match_document;
use crate::rules::diff;

/// One kept selector: its text, its unresolved flag, and the region paths of each match.
type KeptSelector<'a> = (&'a str, bool, Vec<Vec<&'a str>>);

/// Observe a stylesheet on an added view: no before document, and an empty before sheet.
/// The view holds one `.hit` paragraph in the root region of `card`.
fn observe_added(route: &str, css: &str, owner: Option<&str>) -> Vec<RuleObservation> {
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
                path: "card".into(),
                root: true,
            }),
            input_regions: ContainmentPath::default(),
            owner: EvidenceOwner::Entry,
            ignored: false,
        }],
    };
    let matching = match_document(
        &diff(&collect(b""), &collect(css.as_bytes())),
        None,
        Some(&tree),
    );
    attribution::observe_owned(route, &matching, None, Some(&tree), owner)
}

fn kept(rules: &[RuleObservation]) -> Vec<(&str, &RuleIdentity, Vec<KeptSelector<'_>>)> {
    rules
        .iter()
        .map(|rule| {
            let selectors = rule
                .selectors
                .iter()
                .map(|selector| {
                    let matches = selector
                        .matches
                        .iter()
                        .map(|proof| proof.regions().map(|region| region.path.as_str()).collect())
                        .collect();
                    (selector.selector.as_str(), selector.unresolved, matches)
                })
                .collect();
            (rule.stylesheet.as_str(), &rule.identity, selectors)
        })
        .collect()
}

fn added(selectors: &[&str], declarations: &str) -> RuleIdentity {
    let selectors = selectors.iter().map(|selector| (*selector).to_owned());
    (None, Some((selectors.collect(), declarations.to_owned())))
}

fn record(stylesheet: &str, selector: &str, status: RuleStatus) -> RuleEvidence {
    RuleEvidence {
        stylesheet: stylesheet.into(),
        selector: selector.into(),
        status,
        owner: EvidenceOwner::Entry,
    }
}

#[test]
fn observe_keeps_only_matched_or_unresolved_selectors() {
    let route = "static/added.css";
    let rules = observe_added(
        route,
        ".hit,.miss{color:red}.none{color:blue}body{margin:0}",
        None,
    );
    assert_eq!(
        kept(&rules),
        [
            (
                route,
                &added(&[".hit", ".miss"], "color:red"),
                vec![(".hit", false, vec![vec!["card"]])],
            ),
            (
                route,
                &added(&["body"], "margin:0"),
                vec![("body", true, vec![])],
            ),
        ]
    );
    let page = PageObservation {
        component: None,
        rules,
    };
    assert_eq!(
        attribution::attribute([&page]).pages,
        [vec![
            record(route, ".hit", RuleStatus::Matched),
            record(route, "body", RuleStatus::Unresolved),
        ]]
    );
}

#[test]
fn a_stylesheet_whose_changed_rules_match_nothing_keeps_one_marker() {
    let route = "static/unused.css";
    let rules = observe_added(route, ".none{color:blue}.miss,.gone{margin:0}", None);
    let empty: RuleIdentity = (None, None);
    assert_eq!(kept(&rules), [(route, &empty, vec![])]);
    let page = PageObservation {
        component: Some("card".into()),
        rules,
    };
    let result = attribution::attribute([&page]);
    assert_eq!(
        result.pages,
        [vec![record(route, "", RuleStatus::Excluded)]]
    );
    assert_eq!(result.own_pages, OwnPageMatches::new());
    assert_eq!(result.changed_components, BTreeSet::new());
    assert_eq!(result.component_pages, BTreeSet::new());
}

/// A marker of the same route, such as an ownerless head style whose changed rules match
/// nothing, joins the failure in the merge and adds no `excluded` record.
#[test]
fn an_unresolved_whole_sheet_keeps_its_unresolved_record() {
    let route = "document";
    let failed = observe_added(route, ".hit{", Some("card"));
    let empty: RuleIdentity = (None, None);
    assert_eq!(kept(&failed), [(route, &empty, vec![("", true, vec![])])]);
    let unused = observe_added(route, ".none{color:blue}", None);
    let pages = [
        failed.clone(),
        observation::merge([failed, unused].concat()),
    ]
    .map(|rules| PageObservation {
        component: None,
        rules,
    });
    let unresolved = vec![record(route, "", RuleStatus::Unresolved)];
    assert_eq!(
        attribution::attribute(pages.iter()).pages,
        [unresolved.clone(), unresolved]
    );
}
