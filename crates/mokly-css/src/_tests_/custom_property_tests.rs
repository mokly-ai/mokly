//! Changed custom properties and references are kept only where their keep rule applies.

use std::collections::BTreeMap;

use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::document_readers::DocumentReaders;
use crate::match_tree::{MatchElement, MatchTree};
use crate::parsed_cache::{MemoryParsedCss, ParsedCssCache};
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
    Option<(bool, &'a [(ReviewSide, usize)])>,
);

fn tree(name: &str, namespace: &str, attributes: &[(&str, &str)]) -> MatchTree {
    MatchTree {
        elements: vec![MatchElement {
            name: name.into(),
            namespace: namespace.into(),
            attributes: attributes
                .iter()
                .map(|(name, value)| ((*name).into(), (*value).into()))
                .collect::<BTreeMap<_, _>>(),
            parent: None,
            children: Vec::new(),
            text: false,
            regions: Default::default(),
            input_regions: Default::default(),
            owner: EvidenceOwner::Entry,
            ignored: false,
        }],
    }
}

#[test]
fn changed_custom_properties_are_kept_only_where_a_side_matches() {
    let cache = MemoryParsedCss::new(4096);
    let mut readers = DocumentReaders::default();
    readers.add_sheet(cache.parse(b"body{color:var(--x)}"));
    let matching = tree("main", HTML, &[("class", "match")]);
    let other = tree("main", HTML, &[("class", "other")]);
    let svg_link = tree("a", SVG, &[("xlink:href", "#target")]);
    let html_link = tree("a", HTML, &[("xlink:href", "#target")]);
    let svg_icon = tree("svg", SVG, &[("class", "icon"), ("xml:lang", "en")]);
    let html_icon = tree("main", HTML, &[("class", "icon"), ("xml:lang", "en")]);
    let svg_root = tree("svg", SVG, &[("xmlns", "http://www.w3.org/2000/svg")]);
    let svg_literal = tree("svg", SVG, &[(":xmlns", "http://www.w3.org/2000/svg")]);
    let both = [(ReviewSide::Before, 0), (ReviewSide::After, 0)];
    let cases: [Case<'_>; 14] = [
        (
            ".match{--x:1;color:red}",
            ".match{--x:1;color:blue}",
            &matching,
            &matching,
            Some((false, &both)),
        ),
        (
            ".none{--x:1}",
            ".none{color:red}",
            &matching,
            &matching,
            Some((false, &[])),
        ),
        (
            ".match{--x:1}",
            ".match{--x:2}",
            &matching,
            &matching,
            Some((true, &[])),
        ),
        (
            ".match{--x:1}",
            ".match{--x:2}",
            &other,
            &matching,
            Some((true, &[])),
        ),
        (
            ".none{background:url(a.svg);color:red}",
            ".none{background:url(a.svg);color:blue}",
            &matching,
            &matching,
            Some((false, &[])),
        ),
        (
            ".none{background:url(a.svg)}",
            ".none{background:url(b.svg)}",
            &matching,
            &matching,
            Some((true, &[])),
        ),
        (
            "a[*|href]{--x:1}",
            "a[*|href]{--x:2}",
            &svg_link,
            &svg_link,
            Some((true, &[])),
        ),
        (
            "a[*|href]{color:red}",
            "a[*|href]{color:blue}",
            &svg_link,
            &svg_link,
            Some((false, &both)),
        ),
        (
            "a[*|href]{--x:1}",
            "a[*|href]{--x:2}",
            &html_link,
            &html_link,
            None,
        ),
        (
            ".icon:not([xml\\:lang]){--x:1}",
            ".icon:not([xml\\:lang]){--x:2}",
            &svg_icon,
            &svg_icon,
            Some((true, &[])),
        ),
        (
            ".icon:not([xml\\:lang]){--x:1}",
            ".icon:not([xml\\:lang]){--x:2}",
            &html_icon,
            &html_icon,
            None,
        ),
        (
            "svg:not([xmlns]){--x:1}",
            "svg:not([xmlns]){--x:2}",
            &svg_root,
            &svg_root,
            Some((true, &[])),
        ),
        (
            "svg[*|xmlns]{--x:1}",
            "svg[*|xmlns]{--x:2}",
            &svg_root,
            &svg_root,
            Some((true, &[])),
        ),
        (
            "svg:not([*|xmlns]){--x:1}",
            "svg:not([*|xmlns]){--x:2}",
            &svg_literal,
            &svg_literal,
            Some((true, &[])),
        ),
    ];
    // Each case also runs with its documents swapped. Every expected element list holds
    // both sides or none, so it holds in either order, and a one-sided match then
    // appears on each side.
    for (before, after, first, second, expected) in cases {
        for (run, before_tree, after_tree) in [("given", first, second), ("swapped", second, first)]
        {
            let DocumentMatching::Resolved(rules) = match_document(
                &diff(&collect(before.as_bytes()), &collect(after.as_bytes())),
                Some(before_tree),
                Some(after_tree),
                &readers,
            ) else {
                panic!()
            };
            let found: Vec<_> = rules[0]
                .selectors
                .iter()
                .map(|selector| {
                    let elements: Vec<_> = selector
                        .matches()
                        .iter()
                        .map(|element| (element.side, element.element))
                        .collect();
                    (selector.is_unresolved(), elements)
                })
                .collect();
            assert_eq!(
                found,
                expected
                    .into_iter()
                    .map(|(unresolved, elements)| (unresolved, elements.to_vec()))
                    .collect::<Vec<_>>(),
                "{before} -> {after}, {run} documents"
            );
        }
    }
}

#[test]
fn a_comment_between_url_and_its_parenthesis_keeps_them_apart() {
    let ParsedCss::Rules(rules) = collect(b".a{x:url/**/(\"a.svg\");y:url(\"a.svg\")}") else {
        panic!()
    };
    assert!(rules[0].declarations.contains("url ("));
}
