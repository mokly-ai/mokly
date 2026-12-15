//! Ignored content shapes selector structure as in the browser but supplies no match.

use std::collections::BTreeMap;

use mokly_css::rule_collection::collect;
use mokly_css::rule_matching::{DocumentMatching, match_document};
use mokly_css::rules::diff;
use mokly_html::tree::{self, Node, Region, RegionKind};
use mokly_model::review_affected::ReviewSide;

use crate::owned_style_chain_source::DocumentIndex;

use super::document;

/// The CSS before and after, and the expected status and elements.
type Case<'a> = (&'a str, &'a str, bool, &'a [(ReviewSide, usize)]);

/// A `main` whose first child is an ignored clock and whose second child is a notice.
fn nodes() -> Vec<Node> {
    vec![tree::element(
        "main",
        &[],
        vec![
            Node::Region {
                region: Region {
                    id: "clock".into(),
                    kind: RegionKind::Ignore {
                        id: "clock".into(),
                        material_key: None,
                    },
                },
                children: vec![tree::element("time", &[("class", "clock")], vec![])],
            },
            tree::element("p", &[("class", "notice")], vec![]),
        ],
    )]
}

#[test]
fn ignored_siblings_keep_positions_and_supply_no_match() {
    let nodes = nodes();
    let tree = document(&nodes, &BTreeMap::new());
    assert_eq!(
        DocumentIndex::build(&nodes, &BTreeMap::new())
            .elements
            .len(),
        tree.elements.len()
    );
    let notice = [(ReviewSide::Before, 2), (ReviewSide::After, 2)];
    let main = [(ReviewSide::Before, 0), (ReviewSide::After, 0)];
    let cases: [Case<'_>; 5] = [
        (
            ".notice:nth-child(2){--tone:red}",
            ".notice:nth-child(2){--tone:blue}",
            true,
            &[],
        ),
        (
            ".notice:nth-child(2){color:red}",
            ".notice:nth-child(2){color:blue}",
            false,
            &notice,
        ),
        (
            ".clock + .notice{color:red}",
            ".clock + .notice{color:blue}",
            false,
            &notice,
        ),
        (
            "main:has(.clock){color:red}",
            "main:has(.clock){color:blue}",
            false,
            &main,
        ),
        (".clock{--tone:red}", ".clock{--tone:blue}", false, &[]),
    ];
    for (before, after, unresolved, elements) in cases {
        let DocumentMatching::Resolved(rules) = match_document(
            &diff(&collect(before.as_bytes()), &collect(after.as_bytes())),
            Some(&tree),
            Some(&tree),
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
