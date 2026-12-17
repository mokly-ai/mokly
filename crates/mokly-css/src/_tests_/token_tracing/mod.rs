//! Shared document fixtures for token reader matching.

use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::document_readers::DocumentReaders;
use crate::match_tree::{MatchElement, MatchTree};
use crate::parsed_cache::{MemoryParsedCss, ParsedCssCache};
use crate::rule_collection::collect;
use crate::rule_matching::{DocumentMatching, match_document};
use crate::rules::{ParsedCss, diff};

mod trace_tests;
mod unresolved_tests;

fn tree() -> MatchTree {
    let elements = [
        ("html", "", None, vec![1]),
        ("body", "", Some(0), vec![2, 4]),
        ("div", "scope", Some(1), vec![3]),
        ("button", "control", Some(2), vec![]),
        ("aside", "other", Some(1), vec![]),
    ];
    MatchTree {
        elements: elements
            .into_iter()
            .map(|(name, class, parent, children)| MatchElement {
                name: name.into(),
                namespace: "http://www.w3.org/1999/xhtml".into(),
                attributes: [("class".into(), class.into())].into(),
                parent,
                children,
                text: false,
                regions: Default::default(),
                input_regions: Default::default(),
                owner: EvidenceOwner::Entry,
                ignored: false,
            })
            .collect(),
    }
}

fn readers(trees: [Option<&MatchTree>; 2], sources: &[&str]) -> DocumentReaders {
    let cache = MemoryParsedCss::new(16384);
    let mut readers = DocumentReaders::new(trees);
    for text in sources {
        let source = cache.parse(text.as_bytes());
        assert!(matches!(source.rules(), ParsedCss::Rules(_)), "{text}");
        readers.add_sheet(source);
    }
    readers
}

fn matching(
    [before, after]: [&str; 2],
    [left, right]: [Option<&MatchTree>; 2],
    readers: &DocumentReaders,
) -> DocumentMatching {
    match_document(
        &diff(&collect(before.as_bytes()), &collect(after.as_bytes())),
        left,
        right,
        readers,
    )
}

type Proof = (String, bool, Vec<(ReviewSide, usize)>);

fn proofs(matching: DocumentMatching) -> Vec<Proof> {
    let DocumentMatching::Resolved(rules) = matching else {
        panic!("definition must parse");
    };
    assert_eq!(rules.len(), 1);
    rules
        .into_iter()
        .flat_map(|rule| rule.selectors)
        .filter(|selector| selector.is_unresolved() || !selector.matches().is_empty())
        .map(|selector| {
            let unresolved = selector.is_unresolved();
            let matches = selector
                .matches()
                .iter()
                .map(|element| (element.side, element.element))
                .collect();
            (selector.selector, unresolved, matches)
        })
        .collect()
}
