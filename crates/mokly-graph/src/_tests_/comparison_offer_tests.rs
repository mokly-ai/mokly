//! A one-shot comparison reoffers a rendered view after its side's checks.

use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::collection::ComparisonCollectorMock;
use crate::document_store::{DocumentStoreMock, OfferOutcome, Persistence, ReadOutcome};
use crate::error::GraphError;
use crate::types::RenderGeneration;

use super::collection_support;

#[test]
fn comparison_rerender_offers_again_after_closure_and_link_checks() {
    const ROUTE: &str = "page-000/index.html";
    let mut probe = collection_support::probe(4);
    let offers = Arc::new(Mutex::new(Vec::new()));
    let recorded = offers.clone();
    let store = Unimock::new((
        DocumentStoreMock::identity
            .each_call(matching!())
            .returns(Some("native-build".into())),
        DocumentStoreMock::writes_during_capture
            .each_call(matching!())
            .returns(true),
        DocumentStoreMock::load
            .each_call(matching!(_))
            .answers(&|_, _| ReadOutcome::Miss),
        DocumentStoreMock::offer
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, key| {
                if key.0 != ROUTE {
                    return OfferOutcome::Queued;
                }
                let mut recorded = recorded.lock().unwrap();
                recorded.push(key.0);
                if recorded.len() == 1 {
                    OfferOutcome::Dropped
                } else {
                    OfferOutcome::Queued
                }
            })),
    ));
    Arc::get_mut(&mut probe.session.state)
        .unwrap()
        .inputs
        .persistence = Some(Persistence {
        store: Arc::new(store),
        javascript: None,
    });

    probe.options.lock().unwrap().cross_link = true;
    assert!(matches!(
        probe.session.render_all(),
        Err(GraphError::Attempt { failures, .. }) if matches!(
            failures.as_slice(), [GraphError::Invalid { message, .. }]
                if message.contains("logical fragment \"missing\"")
        )
    ));
    probe.options.lock().unwrap().cross_link = false;
    probe.session.comparison_document(ROUTE).unwrap();
    assert!(offers.lock().unwrap().is_empty());

    let mut collector = Unimock::new(
        ComparisonCollectorMock::collect
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(())),
    );
    probe.session.collect_comparison(&mut collector).unwrap();
    assert_eq!(*offers.lock().unwrap(), [ROUTE]);

    probe.options.lock().unwrap().cross_link = true;
    assert!(matches!(
        probe.session.comparison_document(ROUTE),
        Err(GraphError::Invalid { message, .. }) if message.contains("logical fragment \"missing\"")
    ));
    assert_eq!(*offers.lock().unwrap(), [ROUTE]);

    probe.options.lock().unwrap().missing_resource = true;
    assert!(matches!(
        probe.session.render(ROUTE),
        Err(GraphError::Attempt { failures, .. }) if matches!(
            failures.as_slice(), [GraphError::Invalid { message, .. }]
                if message.ends_with("missing target ../assets/missing.png")
        )
    ));
    let fallback = probe.session.comparison_document(ROUTE);
    assert!(
        matches!(
            &fallback,
            Err(GraphError::Invalid { message, .. })
                if message == "page-000/index.html: logical fragment \"missing\" is missing from page-003/index.html"
        ),
        "a fallback with a missing resource must still reject its missing logical fragment"
    );
    assert_eq!(*offers.lock().unwrap(), [ROUTE]);

    {
        let mut options = probe.options.lock().unwrap();
        options.cross_link = false;
        options.missing_resource = false;
    }
    probe.session.comparison_document(ROUTE).unwrap();
    assert_eq!(*offers.lock().unwrap(), [ROUTE, ROUTE]);
}
