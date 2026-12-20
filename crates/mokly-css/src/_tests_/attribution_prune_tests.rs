//! Observations keep only the selectors, the rules, and the match proofs that can change a
//! record, and the kept rules of one call share one route.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};

use crate::attribution::{self, OwnPageMatches, PageObservation, RuleIdentity, RuleObservation};
use crate::containment::ContainmentPath;
use crate::document_readers::DocumentReaders;
use crate::match_tree::{Containment, MatchElement, MatchTree};
use crate::observation;
use crate::rule_collection::collect;
use crate::rule_matching::match_document;
use crate::rules::diff;

/// One kept selector: its text, its unresolved flag, and the region paths of each match.
type KeptSelector<'a> = (&'a str, bool, Vec<Vec<&'a str>>);

/// One kept match proof: its region paths, its input paths, and its trusted owner.
type KeptProof<'a> = (Vec<&'a str>, Option<Vec<&'a str>>, Option<&'a str>);

/// One `p` element with the given classes, region chain, and input chain.
fn paragraph(classes: &str, regions: &ContainmentPath, inputs: &ContainmentPath) -> MatchElement {
    MatchElement {
        name: "p".into(),
        namespace: "http://www.w3.org/1999/xhtml".into(),
        attributes: BTreeMap::from([("class".into(), classes.into())]),
        parent: None,
        children: Vec::new(),
        text: true,
        regions: regions.clone(),
        input_regions: inputs.clone(),
        owner: EvidenceOwner::Entry,
        ignored: false,
    }
}

/// Observe a stylesheet on an added view: no before document, and an empty before sheet.
fn observe_view(
    route: &str,
    css: &str,
    elements: Vec<MatchElement>,
    owner: Option<&str>,
) -> Vec<RuleObservation> {
    let tree = MatchTree { elements };
    let matching = match_document(
        &diff(&collect(b""), &collect(css.as_bytes())),
        None,
        Some(&tree),
        &DocumentReaders::default(),
    );
    attribution::observe_owned(route, &matching, None, Some(&tree), owner)
}

/// Observe a stylesheet on an added view that holds one `.hit` paragraph in the root region
/// of `card`.
fn observe_added(route: &str, css: &str, owner: Option<&str>) -> Vec<RuleObservation> {
    let card = ContainmentPath::default().with_region(Containment {
        instance: None,
        path: "card".into(),
        root: true,
    });
    let elements = vec![paragraph("hit", &card, &ContainmentPath::default())];
    observe_view(route, css, elements, owner)
}

fn paths(path: &ContainmentPath) -> Vec<&str> {
    path.iter().map(|region| region.path.as_str()).collect()
}

/// Each kept selector with the chains and the trusted owner of each kept proof.
fn proofs(rules: &[RuleObservation]) -> Vec<(&str, Vec<KeptProof<'_>>)> {
    rules
        .iter()
        .flat_map(|rule| &rule.selectors)
        .map(|selector| {
            let proofs = selector
                .matches()
                .iter()
                .map(|proof| {
                    (
                        paths(&proof.regions),
                        proof.inputs.as_ref().map(paths),
                        proof.trusted_owner.as_deref(),
                    )
                })
                .collect();
            (selector.selector.as_str(), proofs)
        })
        .collect()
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
                        .matches()
                        .iter()
                        .map(|proof| proof.regions().map(|region| region.path.as_str()).collect())
                        .collect();
                    (
                        selector.selector.as_str(),
                        selector.is_unresolved(),
                        matches,
                    )
                })
                .collect();
            (&*rule.stylesheet, &*rule.identity, selectors)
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

/// The match tree builder gives the elements of one component region one shared region link.
/// Slot content in that region shares the link, but it has its own input chain.
#[test]
fn observe_keeps_one_proof_for_each_distinct_chain() {
    let outside = ContainmentPath::default();
    let card = outside.with_region(Containment {
        instance: None,
        path: "card".into(),
        root: true,
    });
    let badge = card.with_region(Containment {
        instance: Some("badge-1".into()),
        path: "badge".into(),
        root: false,
    });
    let linked = observe_view(
        "static/card.css",
        ".one{color:red}.two{color:blue}",
        vec![
            paragraph("one two", &card, &outside),
            paragraph("two", &badge, &outside),
            paragraph("one two", &card, &outside),
            paragraph("one", &card, &outside),
        ],
        None,
    );
    assert_eq!(
        proofs(&linked),
        [
            (".one", vec![(vec!["card"], None, None)]),
            (
                ".two",
                vec![
                    (vec!["card"], None, None),
                    (vec!["badge", "card"], None, None),
                ],
            ),
        ]
    );
    let owned = observe_view(
        "document",
        ".hit{color:red}",
        vec![
            paragraph("hit", &badge, &badge),
            paragraph("hit", &badge, &card),
            paragraph("hit", &badge, &badge),
        ],
        Some("card"),
    );
    assert_eq!(
        proofs(&owned),
        [(
            ".hit",
            vec![
                (
                    vec!["badge", "card"],
                    Some(vec!["badge", "card"]),
                    Some("card")
                ),
                (vec!["badge", "card"], Some(vec!["card"]), Some("card")),
            ],
        )]
    );
}

/// The kept rules of one view and stylesheet hold one route allocation, not one copy each.
#[test]
fn the_rules_of_one_view_and_stylesheet_share_one_route() {
    let rules = observe_added("static/added.css", ".hit{color:red}.hit{margin:0}", None);
    assert_eq!(rules.len(), 2);
    assert!(
        Arc::ptr_eq(&rules[0].stylesheet, &rules[1].stylesheet),
        "the two kept rules hold two copies of the route"
    );
}
