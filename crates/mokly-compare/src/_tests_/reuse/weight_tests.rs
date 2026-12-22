//! Both observation collections charge detached ancestry and every owned heap buffer,
//! and a validation fact charges the heap of its warnings.

use std::collections::BTreeMap;
use std::mem;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_css::attribution::{self, PageObservation};
use mokly_css::containment::ContainmentPath;
use mokly_css::document_readers::DocumentReaders;
use mokly_css::match_tree::{Containment, MatchElement, MatchTree};
use mokly_css::rule_collection::collect;
use mokly_css::rule_matching::match_document;
use mokly_css::rules::diff;
use mokly_graph::head_validation::ClosureFacts;
use mokly_model::axes::ColorScheme;
use mokly_model::evidence::{EvidenceOwner, ViewEvidence};
use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_model::review::ReviewState;

use crate::comparison_types::{DocumentComparison, ViewKey};
use crate::comparison_views::{ImmutableView, PendingView};
use crate::owned_styles::Changes;
use crate::reuse_budget::Resident;
use crate::reuse_collection::Collection;
use crate::reuse_reads::Recorder;
use crate::validation_inputs::arena_bytes;

/// The resident budget of the collection and of the validation facts, in bytes.
const BOUND: usize = 16384;

#[test]
fn rule_or_warning_heap_or_ancestry_overflow_discards_the_complete_candidate() {
    assert_eq!(retain(false, false, false, &[]), (true, false));
    for owned in [false, true] {
        for ancestry in [false, true] {
            assert_eq!(
                retain(owned, ancestry, true, &[]),
                (false, true),
                "owned={owned}, ancestry={ancestry}"
            );
        }
    }
    assert_eq!(
        retain(false, false, false, &[short_parts(BOUND)]),
        (false, true),
        "a warning whose part list passes the bound"
    );
}

#[test]
fn a_validation_fact_whose_warning_part_list_passes_the_bound_is_not_kept() {
    for (case, warning, kept) in [
        ("a warning of one short part", short_parts(1), Some(1)),
        (
            "a warning whose part list passes the bound",
            short_parts(BOUND),
            None,
        ),
    ] {
        let resident = Resident::new(BOUND);
        let owner = resident.register_optional(arena_bytes()).unwrap();
        let fact = resident.with_optional([Some(owner.id), None], |arenas| {
            let arena = arenas[0].unwrap();
            arena.begin(&resident, "home/index.html");
            arena.finish(
                "home/index.html",
                Some([2; 32]),
                &ClosureFacts {
                    warnings: vec![warning],
                    ..ClosureFacts::default()
                },
                None,
            );
            arena
                .fact("home/index.html", [2; 32])
                .map(|fact| fact.closure.warnings.len())
        });
        assert_eq!(fact, kept, "{case}: the warnings of the kept fact");
    }
}

/// A warning whose message holds short fixed parts: its part list holds at
/// least `bytes` of heap, and its joined text is much shorter.
fn short_parts(bytes: usize) -> Warning {
    let mut message = MessageText::new();
    for _ in 0..bytes.div_ceil(mem::size_of::<MessagePart>()) {
        message.push_fixed(fixed!("w"));
    }
    Warning {
        code: "warning",
        subject: WarningSubject::Route("/".into()),
        message,
    }
}

fn retain(owned: bool, ancestry: bool, large: bool, warnings: &[Warning]) -> (bool, bool) {
    let tree = MatchTree {
        elements: vec![MatchElement {
            name: "p".into(),
            namespace: "http://www.w3.org/1999/xhtml".into(),
            attributes: BTreeMap::from([("class".into(), "hit".into())]),
            parent: None,
            children: vec![],
            text: false,
            regions: ContainmentPath::default().with_region(Containment {
                path: if large && ancestry {
                    "x".repeat(65536)
                } else {
                    "owner".into()
                },
                root: true,
                instance: None,
            }),
            input_regions: ContainmentPath::default(),
            owner: EvidenceOwner::Entry,
            ignored: false,
        }],
    };
    let matching = match_document(
        &diff(&collect(b""), &collect(b".hit{color:red}")),
        None,
        Some(&tree),
        &DocumentReaders::default(),
    );
    let mut rules =
        attribution::observe_owned("sheet.css", &matching, None, Some(&tree), Some("owner"));
    if large && !ancestry {
        rules[0].stylesheet = "s".repeat(65536).into();
    }
    let mut changes = Changes::default();
    let observation = if owned {
        changes.rules = rules;
        PageObservation::default()
    } else {
        PageObservation {
            component: None,
            rules,
        }
    };
    let view = PendingView::new(Arc::new(ImmutableView {
        document: DocumentComparison {
            key: ViewKey {
                viewport: None,
                color_scheme: ColorScheme::Light,
            },
            before_route: None,
            after_route: None,
            state: ReviewState::Changed,
            ignored_ids: vec![],
            evidence: ViewEvidence {
                rules: vec![],
                resources: vec![],
            },
            same_document: false,
        },
        observation,
        material: false,
        inputs: false,
        structure: false,
        root_changed: false,
        proofs: vec![],
        owned: changes,
    }));
    let resident = Resident::new(BOUND);
    let mut collection = Collection::new(resident, None, Some([0; 32]));
    let recorder = Recorder::new(&collection.probes).unwrap();
    collection.compared(Some([1; 32]), &view, warnings, Some(recorder));
    (collection.candidate.is_some(), collection.work.overflowed)
}
