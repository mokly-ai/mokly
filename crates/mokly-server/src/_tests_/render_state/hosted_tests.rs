//! A composed artifact still needs the probe check before it can settle hosted usage.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::background::{self, BackgroundMissMock};
use mokly_graph::cache::Artifact;
use mokly_graph::types::RenderGenerationMock;
use mokly_html::composition::Composed;
use mokly_html::tree;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::usage::CatalogueUsage;
use mokly_static::error::Error;
use mokly_static::frame_probe_error::FrameProbeFailure;
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, GraphDocuments, RenderState};
use crate::background_read::BackgroundRead;
use crate::error::ServerError;
use crate::evidence::Completion;
use crate::host_origin::HostHeaders;
use crate::publication_support;
use crate::warnings::{RenderWarnings, RenderWarningsMock};

use super::{ROUTE, broken, diagnostic, plans, text};

fn warning() -> Warning {
    Warning {
        code: "marker-in-raw-text",
        subject: WarningSubject::Route(ROUTE.into()),
        message: MessageText::from(fixed!("marker in raw text <"))
            .input("textarea")
            .fixed(fixed!("> is ignored")),
    }
}

fn artifact() -> Arc<Artifact> {
    document(&[("data-mokly-frame-probe-link", "0")])
}

fn document(attributes: &[(&str, &str)]) -> Arc<Artifact> {
    Arc::new(Artifact {
        bytes: Vec::new(),
        fragment: None,
        content_type: "text/html".into(),
        document: Some(Composed {
            tree: vec![
                tree::element("head", &[], vec![]),
                tree::element("main", attributes, vec![]),
            ],
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![warning()],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
    })
}

fn hosted(generation: Unimock, warnings: Arc<dyn RenderWarnings>) -> GraphDocuments {
    let origin = "https://host.example".parse().unwrap();
    GraphDocuments::new(
        Arc::new(generation),
        Arc::new(Unimock::new(())),
        warnings,
        Arc::new(Unimock::new(())),
    )
    .with_failure_text(text())
    .with_host_origin(Some(HostHeaders::new(&origin).unwrap()))
}

fn assert_refusal(documents: &GraphDocuments, error: ServerError) {
    let ServerError::FrameProbe { source, warnings } = error else {
        panic!("expected a frame probe refusal, got {error:?}");
    };
    assert!(matches!(
        *source,
        Error::FrameProbe {
            route,
            reason: FrameProbeFailure::Reserved { attribute },
        } if route == ROUTE && attribute.as_str() == "data-mokly-frame-probe-link"
    ));
    assert_eq!(warnings, [warning()]);
    assert_eq!(documents.usage(ROUTE), Some(CatalogueUsage::Unavailable));
    assert_eq!(
        documents.render_state(ROUTE),
        Some(RenderState::Failed(Arc::from([diagnostic("frame probe")])))
    );
}

#[test]
fn a_hosted_foreground_probe_refusal_reports_warnings_and_settles_failure() {
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::render
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(artifact())),
    ));
    let warnings = Unimock::new(
        RenderWarningsMock::report
            .some_call(matching!(_, _))
            .answers(&|_, warnings, failed| {
                assert_eq!(warnings, [warning()]);
                assert!(failed, "a probe refusal must report failed render warnings");
            }),
    );
    let documents = hosted(generation, Arc::new(warnings));
    assert_refusal(&documents, documents.generated(ROUTE).unwrap_err());
}

#[test]
fn a_hosted_background_lookup_settles_a_probe_refusal() {
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::read_background
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(Some(background::BackgroundRead::Complete(artifact())))),
    ));
    let documents = hosted(generation, Arc::new(Unimock::new(())));
    assert_refusal(&documents, documents.background_read(ROUTE).unwrap_err());
}

#[test]
fn a_hosted_background_miss_settles_a_probe_refusal_after_admission() {
    let miss = Unimock::new(
        BackgroundMissMock::complete
            .some_call(matching!(None))
            .answers(&|_, _| Ok(artifact())),
    );
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::read_background
            .some_call(matching!("home/index.mobile.html"))
            .returns(Ok(Some(background::BackgroundRead::Miss(Box::new(miss))))),
    ));
    let documents = hosted(generation, Arc::new(Unimock::new(())));
    let Some(BackgroundRead::Miss(miss)) = documents.background_read(ROUTE).unwrap() else {
        panic!("the lookup must miss");
    };
    assert_eq!(documents.usage(ROUTE), None);
    assert_eq!(documents.render_state(ROUTE), Some(RenderState::Pending));
    assert_refusal(&documents, miss.complete(None).unwrap_err());
}

#[test]
fn a_hosted_background_fallback_settles_a_probe_refusal() {
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::render
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(artifact())),
    ));
    let documents = hosted(generation, Arc::new(Unimock::new(())));
    assert_refusal(&documents, documents.background(ROUTE).unwrap_err());
}

#[test]
fn a_replacement_reads_only_the_probe_refusals_of_the_replaced_catalogue() {
    let renders = AtomicUsize::new(0);
    let generation = Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::render
            .each_call(matching!("home/index.mobile.html"))
            .answers_arc(Arc::new(move |_, _| {
                match renders.fetch_add(1, Ordering::SeqCst) {
                    0 => Ok(document(&[])),
                    1 | 2 => Err(broken()),
                    _ => Ok(artifact()),
                }
            })),
    ));
    let silent = Unimock::new(
        RenderWarningsMock::report
            .each_call(matching!(_, _))
            .returns(()),
    );
    let old = Arc::new(hosted(generation, Arc::new(silent)));
    old.background(ROUTE).unwrap();
    let mut previous = publication_support::snapshot(1, old.clone());
    let snapshot = Arc::get_mut(&mut previous).unwrap();
    snapshot.completed.insert(ROUTE.into(), Completion::Ready);
    snapshot
        .document_keys
        .insert(ROUTE.into(), "document".into());

    assert!(old.generated(ROUTE).is_err());
    let failed = |text| Some(RenderState::Failed(Arc::from([diagnostic(text)])));
    assert_eq!(old.render_state(ROUTE), failed("render"));
    let new = hosted(
        Unimock::new(
            RenderGenerationMock::plans
                .each_call(matching!())
                .returns(plans()),
        ),
        Arc::new(Unimock::new(())),
    )
    .with_replaced(&previous);
    assert_eq!(new.render_state(ROUTE), Some(RenderState::Rendered));
    assert!(old.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), Some(RenderState::Rendered));

    assert!(old.generated(ROUTE).is_err());
    assert_eq!(new.render_state(ROUTE), failed("frame probe"));
    assert_eq!(new.usage(ROUTE), Some(CatalogueUsage::Unavailable));

    let replaced = Arc::downgrade(&old);
    drop((old, previous));
    assert!(
        replaced.upgrade().is_none(),
        "a shared record must not keep the replaced catalogue"
    );
}
