//! Changed custom properties and references are kept only where their keep rule applies.

use std::collections::BTreeMap;

use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::match_tree::{MatchElement, MatchTree};
use crate::rule_collection::collect;
use crate::rule_matching::{DocumentMatching, match_document};
use crate::rules::{ParsedCss, diff};

const HTML: &str = "http://www.w3.org/1999/xhtml";
const SVG: &str = "http://www.w3.org/2000/svg";

/// The CSS before and after, the two documents, and the expected status and elements.
type Case<'a> = (
    &'a str,
    &'a str,
    &'a MatchTree,
    &'a MatchTree,
    bool,
    &'a [(ReviewSide, usize)],
);

fn tree(name: &str, namespace: &str, attribute: (&str, &str)) -> MatchTree {
    MatchTree {
        elements: vec![MatchElement {
            name: name.into(),
            namespace: namespace.into(),
            attributes: BTreeMap::from([(attribute.0.into(), attribute.1.into())]),
            parent: None,
            children: Vec::new(),
            text: false,
            regions: Default::default(),
            input_regions: Default::default(),
            owner: EvidenceOwner::Entry,
        }],
    }
}

#[test]
fn changed_custom_properties_are_kept_only_where_a_side_matches() {
    let matching = tree("main", HTML, ("class", "match"));
    let other = tree("main", HTML, ("class", "other"));
    let svg_link = tree("a", SVG, ("xlink:href", "#target"));
    let html_link = tree("a", HTML, ("xlink:href", "#target"));
    let both = [(ReviewSide::Before, 0), (ReviewSide::After, 0)];
    let cases: [Case<'_>; 9] = [
        (
            ".match{--x:1;color:red}",
            ".match{--x:1;color:blue}",
            &matching,
            &matching,
            false,
            &both,
        ),
        (
            ".none{--x:1}",
            ".none{color:red}",
            &matching,
            &matching,
            false,
            &[],
        ),
        (
            ".match{--x:1}",
            ".match{--x:2}",
            &matching,
            &matching,
            true,
            &[],
        ),
        (
            ".match{--x:1}",
            ".match{--x:2}",
            &other,
            &matching,
            true,
            &[],
        ),
        (
            ".none{background:url(a.svg);color:red}",
            ".none{background:url(a.svg);color:blue}",
            &matching,
            &matching,
            false,
            &[],
        ),
        (
            ".none{background:url(a.svg)}",
            ".none{background:url(b.svg)}",
            &matching,
            &matching,
            true,
            &[],
        ),
        (
            "a[*|href]{--x:1}",
            "a[*|href]{--x:2}",
            &svg_link,
            &svg_link,
            true,
            &[],
        ),
        (
            "a[*|href]{color:red}",
            "a[*|href]{color:blue}",
            &svg_link,
            &svg_link,
            false,
            &both,
        ),
        (
            "a[*|href]{--x:1}",
            "a[*|href]{--x:2}",
            &html_link,
            &html_link,
            false,
            &[],
        ),
    ];
    for (before, after, before_tree, after_tree, unresolved, elements) in cases {
        let DocumentMatching::Resolved(rules) = match_document(
            &diff(&collect(before.as_bytes()), &collect(after.as_bytes())),
            Some(before_tree),
            Some(after_tree),
        ) else {
            panic!()
        };
        let selector = &rules[0].selectors[0];
        let found: Vec<_> = selector
            .elements
            .iter()
            .map(|element| (element.side, element.element))
            .collect();
        assert_eq!(
            (selector.unresolved, found.as_slice()),
            (unresolved, elements),
            "{before} -> {after}"
        );
    }
}

#[test]
fn a_comment_between_url_and_its_parenthesis_keeps_them_apart() {
    let ParsedCss::Rules(rules) = collect(b".a{x:url/**/(\"a.svg\");y:url(\"a.svg\")}") else {
        panic!()
    };
    assert!(rules[0].declarations.contains("url ("));
}
