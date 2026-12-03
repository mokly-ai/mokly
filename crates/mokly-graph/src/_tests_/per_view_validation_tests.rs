//! Incremental validation retains the capture's ordering and store admission.

use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::cache::MemoryCache;
use crate::collection::ComparisonCollectorMock;
use crate::error::{GraphError, Result};
use crate::public_inputs::MemoryClosureInputs;
use crate::session::Session;
use crate::types::{RenderGeneration, RenderSummary};
use crate::workers::{ComparisonWorker, ValidatedView};

use super::collection_support::{self, warning};
use super::persistent_session_tests::install;

fn validate(session: &Session) -> Result<RenderSummary> {
    let mut summary = session.validation_summary();
    for route in session.plans().keys().rev() {
        let view = session
            .input(route)
            .and_then(|input| ValidatedView::from_input(route, &input));
        summary.record_view(route, view);
    }
    let (summary, views) = summary.finish()?;
    for view in views.into_values() {
        session.retain_validated_view(view);
    }
    Ok(summary)
}

#[test]
fn per_view_validation_matches_capture_summary_and_offers_each_document() {
    let mut probe = collection_support::probe_with_cache(
        2,
        Arc::new(MemoryClosureInputs::default()),
        Some(Arc::new(MemoryCache::new(1024 * 1024, 0))),
    );
    let offers = Arc::new(Mutex::new(Vec::new()));
    install(&mut probe.session, None, offers.clone(), false);
    let validated = validate(&probe.session).unwrap();
    let mut collector = Unimock::new(
        ComparisonCollectorMock::collect
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(())),
    );
    let captured = probe.session.collect_comparison(&mut collector).unwrap();
    assert_eq!(validated.documents, 2);
    assert_eq!(validated.documents, captured.documents);
    assert_eq!(
        validated.warnings,
        [
            warning("page-000"),
            warning("page-001"),
            warning("preparation")
        ]
    );
    assert_eq!(validated.warnings, captured.warnings);
    assert_eq!(validated.closure, captured.closure);
    assert_eq!(
        *offers.lock().unwrap(),
        ["page-000/index.html", "page-001/index.html"]
    );
    assert_eq!(*probe.renders.lock().unwrap(), ["page-001", "page-000"]);
    let rendered = probe.session.render_all().unwrap();
    assert_eq!(validated.warnings, rendered.warnings);
    assert_eq!(validated.closure, rendered.closure);
}

#[test]
fn per_view_close_matches_capture_failure_and_unsorted_warnings_in_route_order() {
    let probe = collection_support::probe(4);
    probe
        .options
        .lock()
        .unwrap()
        .invalid
        .extend(["page-001".into(), "page-003".into()]);
    let mut collector = Unimock::new(
        ComparisonCollectorMock::collect
            .some_call(matching!(_, _))
            .returns(Err(GraphError::InputsChanged {
                path: "collector".into(),
            })),
    );
    let captured = probe
        .session
        .collect_comparison(&mut collector)
        .unwrap_err();
    let validated = validate(&probe.session).unwrap_err();
    assert_eq!(validated.to_string(), captured.to_string());
    assert_eq!(
        validated.to_string(),
        probe.session.render_all().unwrap_err().to_string()
    );
    assert_eq!(
        validated.warnings(),
        [
            "preparation",
            "page-000",
            "page-002",
            "page-001",
            "page-003"
        ]
        .map(warning)
    );
    let GraphError::Attempt { failures, .. } = validated else {
        panic!("expected aggregated view failures");
    };
    let failed_entries: Vec<_> = failures
        .into_iter()
        .map(|failure| {
            let GraphError::Document { entry, .. } = failure else {
                panic!("expected a document failure");
            };
            entry
        })
        .collect();
    assert_eq!(failed_entries, ["page-001", "page-003"]);
}
