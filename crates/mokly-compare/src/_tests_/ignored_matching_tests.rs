//! Ignored content shapes selector structure as in the browser but supplies no match.

use std::collections::BTreeMap;

use mokly_css::document_readers::DocumentReaders;
use mokly_css::parsed_cache::{MemoryParsedCss, ParsedCssCache};
use mokly_css::rule_collection::collect;
use mokly_css::rule_matching::{DocumentMatching, match_document};
use mokly_css::rules::diff;
use mokly_html::tree::{self, Node, Region, RegionKind};
use mokly_model::review_affected::ReviewSide;

use crate::owned_style_chain_source::DocumentIndex;

use super::document;

/// The CSS before and after, and the expected status and elements.
type Case<'a> = (&'a str, &'a str, Option<&'a [(ReviewSide, usize)]>);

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
    let tree = document(&nodes, &BTreeMap::new(), &["clock".into()].into());
    assert_eq!(
        DocumentIndex::build(&nodes, &BTreeMap::new())
            .elements
            .len(),
        tree.elements.len()
    );
    let notice = [(ReviewSide::Before, 2), (ReviewSide::After, 2)];
    let main = [(ReviewSide::Before, 0), (ReviewSide::After, 0)];
    let cache = MemoryParsedCss::new(4096);
    let mut readers = DocumentReaders::default();
    readers.add_sheet(cache.parse(b".notice{color:var(--tone)}"));
    let cases: [Case<'_>; 5] = [
        (
            ".notice:nth-child(2){--tone:red}",
            ".notice:nth-child(2){--tone:blue}",
            Some(&notice),
        ),
        (
            ".notice:nth-child(2){color:red}",
            ".notice:nth-child(2){color:blue}",
            Some(&notice),
        ),
        (
            ".clock + .notice{color:red}",
            ".clock + .notice{color:blue}",
            Some(&notice),
        ),
        (
            "main:has(.clock){color:red}",
            "main:has(.clock){color:blue}",
            Some(&main),
        ),
        (".clock{--tone:red}", ".clock{--tone:blue}", None),
    ];
    for (before, after, expected) in cases {
        let DocumentMatching::Resolved(rules) = match_document(
            &diff(&collect(before.as_bytes()), &collect(after.as_bytes())),
            Some(&tree),
            Some(&tree),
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
                .map(|elements| (false, elements.to_vec()))
                .collect::<Vec<_>>(),
            "{before} -> {after}"
        );
    }
}
