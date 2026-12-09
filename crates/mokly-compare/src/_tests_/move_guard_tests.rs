//! Identical move pairing renders only unblocked entries with an unblocked opposite candidate.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{EntryContent, ModelEntry, VisualEntry};
use mokly_model::message_text::MessageText;
use mokly_model::review_affected::ReviewSide;
use unimock::{Clause, MockFn, Unimock, matching};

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
    assert_eq!(texts(&result.diagnostics), Vec::<String>::new());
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
    assert_eq!(texts(&result.diagnostics), Vec::<String>::new());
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
    assert_eq!(texts(&result.diagnostics), Vec::<String>::new());
}

#[test]
fn a_blocked_removed_entry_renders_no_later_signature_on_either_side() {
    let before = catalogue(&["r1", "r2"]);
    let after = catalogue(&["a1", "a2", "b1"]);
    let calls = Arc::new(AtomicUsize::new(0));
    let evidence = Unimock::new((
        counted_signatures(calls.clone(), |side, entry| match (side, entry) {
            (ReviewSide::Before, 0) | (ReviewSide::After, 0 | 1) => "r1 a1 a2",
            _ => "r2 b1",
        }),
        MoveEvidenceMock::equal
            .each_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Ok(true)),
    ));

    let result = Detector.pair(&before, &after, &evidence).unwrap();

    assert_eq!(calls.load(Ordering::SeqCst), 5);
    assert_eq!(
        result
            .moves
            .iter()
            .map(|pair| (pair.previous_path.as_str(), pair.path.as_str()))
            .collect::<Vec<_>>(),
        [("r2", "b1")]
    );
    assert_eq!(
        result.diagnostics,
        ["removed page r1 matches added entries a1 and a2; declare movedFrom to pair it"]
    );
}

/// Builds move evidence that counts signature requests. A guarded pass asks for
/// none, so the mock does not require a call when it is dropped.
fn counted_evidence(calls: Arc<AtomicUsize>) -> impl MoveEvidence {
    Unimock::new(counted_signatures(calls, |_, _| "same")).no_verify_in_drop()
}

/// Counts each signature request and answers with the hash that `hash` gives the
/// requested side and entry.
fn counted_signatures(
    calls: Arc<AtomicUsize>,
    hash: fn(ReviewSide, usize) -> &'static str,
) -> impl Clause {
    MoveEvidenceMock::signature
        .each_call(matching!(_, _, _))
        .answers_arc(Arc::new(move |_, side, entry, _| {
            calls.fetch_add(1, Ordering::SeqCst);
            Ok(MoveSignature {
                hash: hash(side, entry).into(),
                unignored_hash: hash(side, entry).into(),
                ignores: Vec::new(),
            })
        }))
}

/// The joined text of each pairing diagnostic, in order.
fn texts(diagnostics: &[MessageText]) -> Vec<String> {
    diagnostics.iter().map(MessageText::joined).collect()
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
