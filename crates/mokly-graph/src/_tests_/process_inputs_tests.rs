//! After an edit of an input that a process reads only at its start, no key names a render.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use unimock::{MockFn, Unimock, matching};

use super::build_cache_tests::{composed, composed_side};
use crate::base_files::base_files_tests::files;
use crate::cache::MemoryCache;
use crate::cache_handle::{ProcessInputsMock, RenderCacheHandle};
use crate::comparison_proof::{ComparisonRead, ProofMode};
use crate::document_store::{DocumentStoreMock, OfferOutcome, Persistence, ReadOutcome, StoreKey};
use crate::session::Session;
use crate::types::RenderGeneration;
use crate::view_validation::ViewValidation;

/// The same inputs until the value becomes false.
fn inputs(hold: &Arc<AtomicBool>) -> Arc<Unimock> {
    let hold = hold.clone();
    let hold = move |_: &Unimock| hold.load(Ordering::Relaxed);
    let clause = (ProcessInputsMock::hold.each_call(matching!())).answers_arc(Arc::new(hold));
    Arc::new(Unimock::new(clause).no_verify_in_drop())
}

struct Side {
    session: Session,
    renders: Arc<AtomicUsize>,
    hold: Arc<AtomicBool>,
}

impl Side {
    fn new(cache: RenderCacheHandle, markup: &'static str) -> Self {
        let hold = Arc::new(AtomicBool::new(true));
        let cache = cache.with_inputs(inputs(&hold));
        let (session, renders) = composed_side(&cache, move || Ok(composed(markup)));
        Self {
            session,
            renders,
            hold,
        }
    }

    fn edit(&self) {
        self.hold.store(false, Ordering::Relaxed);
    }

    fn route(&self) -> &str {
        self.session.plans().keys().next().unwrap()
    }

    fn read(&self) -> String {
        let document = self.session.render(self.route()).unwrap();
        String::from_utf8(document.bytes.clone()).unwrap()
    }

    fn renders(&self) -> usize {
        self.renders.load(Ordering::Relaxed)
    }
}

fn sides() -> (Side, Side) {
    let cache = RenderCacheHandle::new(Arc::new(MemoryCache::new(1024 * 1024, 0)));
    let base = cache.for_base(files(&[]));
    (
        Side::new(cache, "<p>head</p>"),
        Side::new(base, "<p>base</p>"),
    )
}

#[test]
fn a_base_takes_the_head_render_while_the_inputs_of_both_sides_hold() {
    let (head, base) = sides();
    assert_eq!(head.read(), base.read());
    assert_eq!((head.renders(), base.renders()), (1, 0));
}

#[test]
fn a_base_takes_no_head_render_from_a_process_with_an_edited_input() {
    let (head, base) = sides();
    head.edit();
    assert!(head.read().contains("head"));
    assert!(base.read().contains("base"));
    assert_eq!(base.renders(), 1);
}

#[test]
fn a_base_with_an_edited_input_takes_no_head_render_from_before_the_edit() {
    let (head, base) = sides();
    assert!(head.read().contains("head"));
    base.edit();
    assert!(base.read().contains("base"));
}

#[test]
fn a_base_takes_no_held_head_render_with_an_edited_input() {
    let (head, base) = sides();
    head.edit();
    let stopped = Arc::new(AtomicBool::new(false));
    let (head_reads, base_reads) = (
        ViewValidation::new(stopped.clone()),
        ViewValidation::new(stopped),
    );
    let route = head.route();
    let slot = head_reads.read_slot(&head.session, route).unwrap();
    let _base = (base_reads.read_paired_slot(&base.session, route, Some(&slot))).unwrap();
    assert_eq!(base.renders(), 1);
}

#[test]
fn a_key_proves_no_equal_documents_after_an_edit() {
    let (head, base) = sides();
    let proof = |side: &Side| {
        side.session
            .comparison_identity(ComparisonRead::Document, side.route(), ProofMode::Current)
    };
    assert!(proof(&head).is_some());
    assert_eq!(proof(&head), proof(&base));
    head.edit();
    assert_eq!(proof(&head), None);
}

/// Use this store for the documents of a side.
fn store(side: &mut Side, clauses: impl unimock::Clause) {
    let identity = (DocumentStoreMock::identity.each_call(matching!()))
        .returns(Some("native-build".to_owned()));
    let store = Unimock::new((identity, clauses)).no_verify_in_drop();
    let state = Arc::get_mut(&mut side.session.state).unwrap();
    state.inputs.persistence = Some(Persistence {
        javascript: None,
        store: Arc::new(store),
    });
}

#[test]
fn a_store_gives_no_document_after_an_edit() {
    let (mut head, _) = sides();
    let stored = (DocumentStoreMock::contains.each_call(matching!(_))).returns(true);
    store(&mut head, stored);
    assert!(head.session.has_stored_document(head.route()));
    head.edit();
    assert!(!head.session.has_stored_document(head.route()));
    assert!(head.read().contains("head"));
}

#[test]
fn a_store_gets_no_document_that_was_rendered_before_an_edit() {
    for (edit, expected) in [(false, 1), (true, 0)] {
        let (mut head, _) = sides();
        let offers = Arc::new(AtomicUsize::new(0));
        let count = offers.clone();
        let offer = move |_: &Unimock, _, _| {
            count.fetch_add(1, Ordering::Relaxed);
            OfferOutcome::Queued
        };
        store(
            &mut head,
            (
                (DocumentStoreMock::load.each_call(matching!(_)))
                    .answers(&|_, _| ReadOutcome::Miss),
                (DocumentStoreMock::offer.each_call(matching!(_, _))).answers_arc(Arc::new(offer)),
            ),
        );
        head.session.raw(head.route()).unwrap();
        if edit {
            head.edit();
        }
        head.session.offer_document(head.route());
        assert_eq!(offers.load(Ordering::Relaxed), expected);
    }
}
