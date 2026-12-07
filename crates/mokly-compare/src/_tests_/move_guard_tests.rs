//! Identical move pairing renders only entries with an opposite candidate.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{EntryContent, ModelEntry, VisualEntry};
use unimock::{MockFn, Unimock, matching};

use crate::move_types::{MoveDetector, MoveEvidence, MoveEvidenceMock, MoveSignature};
use crate::moves::Detector;

use super::moves_tests::catalogue;

#[test]
fn an_added_entry_with_no_removed_candidate_renders_no_signature() {
    let before = catalogue(&["home"]);
    let after = catalogue(&["home", "new"]);
    let calls = Arc::new(AtomicUsize::new(0));
    let evidence = counted_evidence(calls.clone());

    let result = Detector.pair(&before, &after, &evidence).unwrap();

    assert_eq!(calls.load(Ordering::SeqCst), 0);
    assert_eq!(result.moves.len(), 0);
    assert_eq!(result.diagnostics, Vec::<String>::new());
}

#[test]
fn entries_of_different_kinds_render_no_signature() {
    let before = catalogue(&["old"]);
    let mut after = catalogue(&["new"]);
    after.entries[0] = entry(
        "new",
        EntryContent::Screen {
            visual: visual(),
            address: None,
            use_case_paths: Vec::new(),
        },
        None,
    );
    let calls = Arc::new(AtomicUsize::new(0));
    let evidence = counted_evidence(calls.clone());

    let result = Detector.pair(&before, &after, &evidence).unwrap();

    assert_eq!(calls.load(Ordering::SeqCst), 0);
    assert_eq!(result.moves.len(), 0);
    assert_eq!(result.diagnostics, Vec::<String>::new());
}

#[test]
fn a_component_parent_with_only_removed_variants_renders_no_signature() {
    let mut before = catalogue(&["old/compact"]);
    before.entries[0] = entry(
        "old/compact",
        EntryContent::Component {
            visual: visual(),
            element: None,
            slots: Vec::new(),
            supplied_slots: Vec::new(),
            from_stories: false,
            story: None,
        },
        Some("old"),
    );
    let mut after = catalogue(&["new"]);
    after.entries[0] = entry(
        "new",
        EntryContent::Component {
            visual: visual(),
            element: None,
            slots: Vec::new(),
            supplied_slots: Vec::new(),
            from_stories: false,
            story: None,
        },
        None,
    );
    let calls = Arc::new(AtomicUsize::new(0));
    let evidence = counted_evidence(calls.clone());

    let result = Detector.pair(&before, &after, &evidence).unwrap();

    assert_eq!(calls.load(Ordering::SeqCst), 0);
    assert_eq!(result.moves.len(), 0);
    assert_eq!(result.diagnostics, Vec::<String>::new());
}

/// Builds move evidence that counts signature requests. A guarded pass asks for
/// none, so the mock does not require a call when it is dropped.
fn counted_evidence(calls: Arc<AtomicUsize>) -> impl MoveEvidence {
    Unimock::new(
        MoveEvidenceMock::signature
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                calls.fetch_add(1, Ordering::SeqCst);
                Ok(MoveSignature {
                    hash: "same".into(),
                    unignored_hash: "same".into(),
                    ignores: Vec::new(),
                })
            })),
    )
    .no_verify_in_drop()
}

fn entry(path: &str, content: EntryContent, variant_of: Option<&str>) -> ModelEntry {
    let mut entry = catalogue(&[path]).entries.into_iter().next().unwrap();
    entry.content = content;
    entry.metadata.variant_of = variant_of.map(str::to_owned);
    entry
}

fn visual() -> VisualEntry {
    VisualEntry {
        color_schemes: vec![ColorScheme::Light],
        prop_schema: Default::default(),
        props: Default::default(),
        controls: Default::default(),
        control_order: Vec::new(),
    }
}
