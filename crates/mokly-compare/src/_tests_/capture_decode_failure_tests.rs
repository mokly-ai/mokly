//! Failed facts and closure reads use the source while retained probes stay quiet.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::sync::Arc;

use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_graph::document_error::{CodecError, CodecInternalError};
use mokly_graph::types::{RenderGeneration, RenderGenerationMock, RenderSummary};
use mokly_html::composition::Composed;
use mokly_model::usage::CatalogueUsage;
use mokly_test_support::capture::Trace;
use tracing::Level;
use unimock::{MockFn, Unimock, matching};

use crate::capture_restore::DocumentRestorerMock;
use crate::captured_views::CapturedViews;

use super::{CapturedGeneration, CapturedView};

const ROUTE: &str = "base/index.html";

#[test]
fn a_failed_usage_decode_reads_the_source_usage_and_logs_once() {
    let generation = generation(
        Unimock::new(
            RenderGenerationMock::comparison_usage
                .some_call(matching!((route) if *route == ROUTE))
                .returns(Ok(Some(CatalogueUsage::Unavailable))),
        ),
        Unimock::new(
            DocumentRestorerMock::usage
                .some_call(matching!(_))
                .returns(Err(decode_error())),
        ),
    );
    let trace = Trace::default();
    let actual = trace
        .in_scope(|| generation.comparison_usage(ROUTE))
        .unwrap();
    assert_eq!(actual, Some(CatalogueUsage::Unavailable));
    assert_single_error(&trace);
}

#[test]
fn a_failed_closure_decode_reads_the_source_closure_and_logs_once() {
    let generation = generation(
        Unimock::new(
            RenderGenerationMock::closure
                .some_call(matching!((route) if *route == ROUTE))
                .returns(Ok(Closure {
                    files: ["source.svg".into()].into(),
                    ..Default::default()
                })),
        ),
        Unimock::new(
            DocumentRestorerMock::closure
                .some_call(matching!(_))
                .returns(Err(decode_error())),
        ),
    );
    let trace = Trace::default();
    let actual = trace.in_scope(|| generation.closure(ROUTE)).unwrap();
    assert_eq!(actual.files, BTreeSet::from(["source.svg".into()]));
    assert_single_error(&trace);
}

#[test]
fn a_failed_closure_decode_declines_retained_evidence_and_input() {
    let generation = generation(
        Unimock::new(()),
        Unimock::new((
            DocumentRestorerMock::proves_restore
                .some_call(matching!())
                .returns(true),
            DocumentRestorerMock::closure
                .each_call(matching!(_))
                .answers(&|_, _| Err(decode_error()))
                .n_times(2),
        )),
    );
    let trace = Trace::default();
    let actual = trace.in_scope(|| {
        (
            generation.retained_document_evidence(ROUTE).is_some(),
            generation.retained_comparison_input(ROUTE).is_some(),
        )
    });
    assert_eq!(actual, (false, false));
    assert!(trace.events().is_empty());
}

fn assert_single_error(trace: &Trace) {
    let errors: Vec<_> = trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::ERROR)
        .collect();
    assert_eq!(errors.len(), 1);
    let fields = &errors[0].fields;
    assert_eq!(
        fields
            .iter()
            .map(|(name, _)| name.as_str())
            .collect::<Vec<_>>(),
        ["message"]
    );
    assert!(!fields[0].1.contains("private codec failure"));
    assert!(!fields[0].1.contains(ROUTE));
}

fn decode_error() -> CodecError {
    CodecInternalError::Io {
        source: io::Error::other("private codec failure"),
    }
    .into()
}

fn generation(source: Unimock, restorer: Unimock) -> CapturedGeneration {
    let artifact = Artifact {
        bytes: b"captured document".to_vec(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![],
            usage: CatalogueUsage::Pending,
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
            repository_loads: Default::default(),
        }),
    };
    let view = CapturedView::encode(
        &artifact,
        Closure {
            files: ["captured.svg".into()].into(),
            ..Default::default()
        },
    )
    .unwrap();
    CapturedGeneration {
        source: Arc::new(source),
        views: CapturedViews::from_iter([(ROUTE.into(), view)]),
        summary: RenderSummary::default(),
        styles: BTreeMap::new(),
        retained_bytes: 0,
        encoded_bytes: 0,
        restorer: Box::new(restorer),
    }
}
