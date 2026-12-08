//! Incremental validation retains the capture's ordering and store admission.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::cache::MemoryCache;
use crate::collection::ComparisonCollectorMock;
use crate::comparison_input::RetainedComparisonInput;
use crate::comparison_proof::{ComparisonRead, ProofMode};
use crate::document_codec::EncodedView;
use crate::error::{GraphError, Result};
use crate::policy::{PublicFile, PublicPolicyMock};
use crate::public_inputs::MemoryClosureInputs;
use crate::resource_inputs::ResourceInputsMock;
use crate::session::Session;
use crate::types::{RenderGeneration, RenderSummary};
use crate::view_validation::ViewValidation;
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
fn comparison_uses_the_validated_closure_without_walking_it_again() {
    let route = "page-000/index.html";
    let reads = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(Node {
                    identity: "/repo/icon.png".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("icon-digest".into())),
        PublicPolicyMock::check
            .some_call(matching!("icon.png"))
            .returns(Ok(PublicFile {
                path: "icon.png".into(),
                absolute: "/repo/icon.png".into(),
            })),
        ResourceInputsMock::record
            .some_call(matching!("page-000/index.html", "icon.png", _))
            .returns(())
            .once(),
        ResourceInputsMock::retain
            .some_call(matching!("page-000/index.html"))
            .returns(()),
        ResourceInputsMock::paths
            .some_call(matching!("page-000/index.html"))
            .returns(BTreeMap::new()),
        ResourceInputsMock::release
            .some_call(matching!("page-000/index.html"))
            .returns(()),
    )));
    let probe = collection_support::probe_with_asset(reads);

    let validation = Arc::new(ViewValidation::new(Arc::new(AtomicBool::new(false))));
    let pass = probe
        .session
        .for_view_pass(validation.clone(), None)
        .unwrap();
    let slot = validation.read_slot(&probe.session, route).unwrap();
    let artifact = pass.comparison_document(route).unwrap();
    let retained = pass.retained_comparison_input(route);
    assert!(
        matches!(&retained, Some(RetainedComparisonInput::Ready(input))
        if input.closure.files == BTreeSet::from(["icon.png".into()])
            && Arc::ptr_eq(&input.artifact, &artifact)),
        "expected the validated input, got {retained:?}"
    );
    let evidence = pass.retained_document_evidence(route).unwrap();
    assert_eq!(evidence.closure.files, BTreeSet::from(["icon.png".into()]));
    assert_eq!(
        evidence.identity,
        EncodedView::comparison_identity(&artifact).unwrap()
    );
    assert_eq!(
        pass.comparison_identity(ComparisonRead::Document, route, ProofMode::Retained),
        Some(evidence.identity)
    );
    assert!(
        pass.comparison_identity(ComparisonRead::Closure, route, ProofMode::Retained)
            .is_some()
    );
    assert_eq!(pass.closure(route).unwrap().files, evidence.closure.files);
    drop(slot);
    assert!(pass.retained_document_evidence(route).is_none());
    assert!(pass.retained_comparison_input(route).is_none());
    assert_eq!(
        pass.comparison_identity(ComparisonRead::Document, route, ProofMode::Retained),
        None
    );
    assert_eq!(
        pass.comparison_identity(ComparisonRead::Closure, route, ProofMode::Retained),
        None
    );
    assert_eq!(validation.finish(&probe.session).unwrap().documents, 1);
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
