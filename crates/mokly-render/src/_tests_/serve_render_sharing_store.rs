//! Explicit document-store phases for render-sharing tests.

use std::sync::{Arc, Mutex};

use mokly_graph::cache::Artifact;
use mokly_graph::document_store::{DocumentStoreMock, OfferOutcome, ReadOutcome, StoreKey};
use mokly_graph::key::NodeKey;
use unimock::{Clause, MockFn, Unimock, matching};

pub(crate) type Offer = (StoreKey, NodeKey);

pub(crate) fn store_key(document: &NodeKey) -> StoreKey {
    StoreKey::new(document, "12:native-buildsame-persistence")
}

pub(crate) fn only_offer(offers: &Mutex<Vec<Offer>>) -> Offer {
    let offers = offers.lock().unwrap();
    assert_eq!(offers.len(), 1);
    offers[0].clone()
}

/// The clauses of a write phase. Each offer goes to `offers`, which the test reads before the
/// next phase builds its own mock.
fn write_clauses(offers: Arc<Mutex<Vec<Offer>>>) -> impl Clause {
    (
        DocumentStoreMock::identity
            .each_call(matching!())
            .returns(Some("native-build".into())),
        DocumentStoreMock::load
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| ReadOutcome::Miss))
            .at_least_times(0),
        DocumentStoreMock::offer
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, key, document| {
                offers.lock().unwrap().push((key, document));
                OfferOutcome::Queued
            }))
            .at_least_times(0),
    )
}

/// The write phase of a base. A base cache miss probes the head store key first, so this mock
/// also declares `contains`; `unimock` fails a mock function that gets no call.
pub(crate) fn base_write_store(offers: Arc<Mutex<Vec<Offer>>>) -> Arc<Unimock> {
    Arc::new(Unimock::new((
        write_clauses(offers),
        DocumentStoreMock::contains
            .each_call(matching!(_))
            .returns(false),
    )))
}

/// The write phase of a head. A head never probes the head store key, so it declares no
/// `contains`.
pub(crate) fn head_write_store(offers: Arc<Mutex<Vec<Offer>>>) -> Arc<Unimock> {
    Arc::new(Unimock::new(write_clauses(offers)))
}

pub(crate) fn head_restart_store(document: &NodeKey) -> Arc<Unimock> {
    let expected = store_key(document);
    Arc::new(Unimock::new((
        DocumentStoreMock::identity
            .each_call(matching!())
            .returns(Some("native-build".into())),
        DocumentStoreMock::load
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                assert_eq!(key, &expected);
                ReadOutcome::Miss
            }))
            .once(),
        DocumentStoreMock::offer
            .each_call(matching!(_, _))
            .returns(OfferOutcome::Queued)
            .at_least_times(0),
    )))
}

pub(crate) fn base_restart_store(
    plain_document: &NodeKey,
    base_document: &NodeKey,
    saved: Arc<Artifact>,
) -> Arc<Unimock> {
    let head_key = store_key(plain_document);
    let base_key = store_key(base_document);
    Arc::new(Unimock::new((
        DocumentStoreMock::identity
            .each_call(matching!())
            .returns(Some("native-build".into())),
        DocumentStoreMock::contains
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                assert_eq!(key, &head_key);
                false
            }))
            .once(),
        DocumentStoreMock::load
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                assert_eq!(key, &base_key);
                ReadOutcome::Hit(saved.clone())
            }))
            .once(),
    )))
}

pub(crate) fn base_prefers_head_store(
    plain_document: &NodeKey,
    saved: Arc<Artifact>,
) -> Arc<Unimock> {
    let head_key = store_key(plain_document);
    let probed_key = head_key.clone();
    Arc::new(Unimock::new((
        DocumentStoreMock::identity
            .each_call(matching!())
            .returns(Some("native-build".into())),
        DocumentStoreMock::contains
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                assert_eq!(key, &probed_key);
                true
            }))
            .once(),
        DocumentStoreMock::load
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, key| {
                assert_eq!(key, &head_key);
                ReadOutcome::Hit(saved.clone())
            }))
            .once(),
    )))
}
