//! Each declared document is pending until a render ends, and then keeps the result of
//! its newest render and delivery check, with the reporter's text of a failure.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_model::axes::ColorScheme;
use mokly_model::build_state::BuildDiagnostic;
use mokly_model::host_origin::HostOrigin;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, GraphDocuments, RenderState};
use crate::diagnostics::FailureTextMock;
use crate::error::{InternalError, ServerError};
use crate::host_origin::HostHeaders;
use crate::warnings::TracingWarnings;

#[path = "render_state/hosted_tests.rs"]
mod hosted_tests;

const ROUTE: &str = "home/index.mobile.html";

fn plans() -> BTreeMap<String, DocumentPlan> {
    BTreeMap::from([(
        ROUTE.into(),
        DocumentPlan {
            resource_key: "resource".into(),
            route: ROUTE.into(),
            key: NodeKey("document".into()),
            entry: 0,
            viewport: None,
            color_scheme: ColorScheme::Light,
            stylesheets: vec![],
        },
    )])
}

fn artifact() -> Arc<Artifact> {
    Arc::new(Artifact {
        bytes: b"<h1>Home</h1>".to_vec(),
        content_type: "text/html".into(),
        fragment: None,
        document: None,
        elements: None,
    })
}

fn broken() -> GraphError {
    GraphError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Cancelled,
            message: "the render failed".into(),
        },
    }
}

fn diagnostic(text: &str) -> BuildDiagnostic {
    BuildDiagnostic {
        code: "build-invalid".into(),
        text: format!("[mokly/build-invalid] {text}"),
    }
}

/// The reporter's text names the error variant that it was given. A render that
/// succeeds asks for no text.
fn text() -> Arc<Unimock> {
    Arc::new(
        Unimock::new(
            FailureTextMock::diagnostics
                .each_call(matching!(_))
                .answers(&|_, error| match error {
                    ServerError::Render { .. } => vec![diagnostic("render")],
                    ServerError::Internal(InternalError::MissingDocument { .. }) => {
                        vec![diagnostic("missing document")]
                    }
                    ServerError::FrameProbe { .. } => vec![diagnostic("frame probe")],
                    _ => vec![diagnostic("other")],
                }),
        )
        .no_verify_in_drop(),
    )
}

#[test]
fn a_document_keeps_the_result_of_its_newest_foreground_render() {
    let renders = Arc::new(AtomicUsize::new(0));
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::render
            .each_call(matching!("home/index.mobile.html"))
            .answers_arc(Arc::new({
                let renders = renders.clone();
                move |_, _| match renders.fetch_add(1, Ordering::SeqCst) {
                    0 | 2 => Err(broken()),
                    _ => Ok(artifact()),
                }
            })),
    ));
    let documents = GraphDocuments::new(
        Arc::new(generation),
        Arc::new(Unimock::new(())),
        Arc::new(TracingWarnings),
        Arc::new(Unimock::new(())),
    )
    .with_failure_text(text());
    assert_eq!(documents.render_state(ROUTE), Some(RenderState::Pending));
    assert_eq!(documents.render_state("other/index.html"), None);
    let failed = Some(RenderState::Failed(Arc::from([diagnostic("render")])));
    assert!(documents.generated(ROUTE).is_err());
    assert_eq!(documents.render_state(ROUTE), failed);
    assert!(documents.generated(ROUTE).unwrap().is_some());
    assert_eq!(documents.render_state(ROUTE), Some(RenderState::Rendered));
    assert!(documents.generated(ROUTE).is_err());
    assert_eq!(documents.render_state(ROUTE), failed);
}

#[test]
fn a_hosted_render_without_a_document_fails_before_delivery() {
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::render
            .each_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(artifact())),
    ));
    let origin = "https://host.example".parse::<HostOrigin>().unwrap();
    let documents = GraphDocuments::new(
        Arc::new(generation),
        Arc::new(Unimock::new(())),
        Arc::new(TracingWarnings),
        Arc::new(Unimock::new(())),
    )
    .with_host_origin(Some(HostHeaders::new(&origin).unwrap()))
    .with_failure_text(text());
    assert!(matches!(
        documents.element_map(ROUTE),
        Err(ServerError::Internal(InternalError::MissingDocument { route })) if route == ROUTE
    ));
    assert!(matches!(
        documents.generated(ROUTE),
        Err(ServerError::Internal(InternalError::MissingDocument { .. }))
    ));
    assert_eq!(documents.usage(ROUTE), Some(CatalogueUsage::Unavailable));
    assert_eq!(
        documents.render_state(ROUTE),
        Some(RenderState::Failed(Arc::from([diagnostic(
            "missing document"
        )])))
    );
}

#[test]
fn background_renders_record_their_results_like_foreground_renders() {
    for failed in [false, true] {
        let generation = Unimock::new((
            RenderGenerationMock::plans
                .each_call(matching!())
                .returns(plans()),
            RenderGenerationMock::read_background
                .some_call(matching!("home/index.mobile.html"))
                .answers_arc(Arc::new(move |_, _| {
                    if failed {
                        Err(broken())
                    } else {
                        Ok(Some(mokly_graph::background::BackgroundRead::Complete(
                            artifact(),
                        )))
                    }
                })),
        ));
        let documents = GraphDocuments::new(
            Arc::new(generation),
            Arc::new(Unimock::new(())),
            Arc::new(TracingWarnings),
            Arc::new(Unimock::new(())),
        )
        .with_failure_text(text());
        assert_eq!(documents.background_read(ROUTE).is_err(), failed);
        let expected = if failed {
            RenderState::Failed(Arc::from([diagnostic("render")]))
        } else {
            RenderState::Rendered
        };
        assert_eq!(documents.render_state(ROUTE), Some(expected), "{failed}");
    }
}

#[test]
fn a_background_miss_records_the_result_of_its_resumed_render() {
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::read_background
            .some_call(matching!("home/index.mobile.html"))
            .returns(Ok(None)),
        RenderGenerationMock::render
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Err(broken())),
    ));
    let documents = GraphDocuments::new(
        Arc::new(generation),
        Arc::new(Unimock::new(())),
        Arc::new(TracingWarnings),
        Arc::new(Unimock::new(())),
    )
    .with_failure_text(text());
    let Ok(Some(crate::background_read::BackgroundRead::Miss(miss))) =
        documents.background_read(ROUTE)
    else {
        panic!("the lookup must miss");
    };
    assert_eq!(documents.render_state(ROUTE), Some(RenderState::Pending));
    assert!(miss.complete(None).is_err());
    assert_eq!(
        documents.render_state(ROUTE),
        Some(RenderState::Failed(Arc::from([diagnostic("render")])))
    );
}
