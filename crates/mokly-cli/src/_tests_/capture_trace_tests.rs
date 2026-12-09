//! Capture timing output uses the injected clock and preserves error-then-ok status.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::{Comparison, ComparisonRequest};
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::error::GraphError;
use mokly_graph::key::{NodeKind, key};
use mokly_graph::types::{ComparisonCapture, DocumentPlan, RenderGenerationMock, RenderSummary};
use mokly_model::axes::ColorScheme;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use unimock::{MockFn, Unimock, matching};

use super::serve_trace_tests::capture;

#[test]
fn head_capture_records_the_head_side() {
    let records = capture(|| {
        let engine = Engine {
            moves: Arc::new(Unimock::new(())),
            css: Arc::new(MemoryParsedCss::new(1024)),
        };
        let head = Arc::new(Unimock::new((
            RenderGenerationMock::comparison_capture
                .next_call(matching!())
                .returns(None),
            RenderGenerationMock::collect_comparison
                .next_call(matching!(_))
                .returns(Ok(RenderSummary::default())),
            RenderGenerationMock::resource_routes
                .next_call(matching!())
                .returns(vec![]),
        )));
        engine.capture_head(head).unwrap();
    });
    let captured: Vec<_> = records
        .iter()
        .filter(|record| record["stage"] == "review.capture-side")
        .collect();
    assert_eq!(captured.len(), 3);
    assert_eq!(captured[0]["side"], "head");
    assert_eq!(captured[1]["side"], "head");
    assert_eq!(captured[2]["side"], "head");
    assert_eq!(captured[1]["views"], 0);
    assert_eq!(captured[2]["status"], "ok");
}

#[test]
fn failed_capture_never_records_ok_or_success_counts() {
    let records = capture(|| {
        let engine = Engine {
            moves: Arc::new(Unimock::new(())),
            css: Arc::new(MemoryParsedCss::new(1024)),
        };
        let before = Arc::new(Unimock::new((
            RenderGenerationMock::comparison_capture
                .next_call(matching!())
                .returns(None),
            RenderGenerationMock::collect_comparison
                .next_call(matching!(_))
                .returns(Err(GraphError::Runtime {
                    source: RuntimeDiagnostic {
                        code: RuntimeCode::Cancelled,
                        message: MessageText::new().input("private cancellation detail"),
                    },
                })),
        )));
        let request = ComparisonRequest {
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            catalogue_identity: "b".repeat(64),
        };
        assert!(
            engine
                .capture_base(before)
                .and_then(|before| engine.compare_prepared(
                    &request,
                    before,
                    Arc::new(Unimock::new(()))
                ))
                .is_err()
        );
    });
    let captured: Vec<_> = records
        .iter()
        .filter(|record| record["stage"] == "review.capture-side")
        .collect();
    let validation: Vec<_> = records
        .iter()
        .filter(|record| record["stage"] == "review.capture-validate")
        .collect();
    assert_eq!(validation.len(), 2);
    assert_eq!(validation[1]["event"], "end");
    assert_eq!(validation[1]["status"], "error");
    assert_eq!(validation[0]["parentId"], captured[0]["id"]);
    assert!(
        !serde_json::to_string(&validation)
            .unwrap()
            .contains("private cancellation detail")
    );
    assert_eq!(captured.len(), 2);
    for record in &captured {
        assert_eq!(record["side"], "base");
    }
    assert_eq!(captured[0]["event"], "start");
    assert_eq!(captured[1]["event"], "end");
    assert_eq!(captured[1]["status"], "error");
    for record in captured {
        assert!(record.get("views").is_none());
        assert!(record.get("uncapturedViews").is_none());
        assert!(record.get("retainedBytes").is_none());
        assert!(record.get("encodedBytes").is_none());
        assert!(!record.to_string().contains("private cancellation detail"));
    }
}

#[test]
fn successful_capture_emits_retention_counts_and_keeps_view_counts_off_end_records() {
    let records = capture(|| {
        let span = tracing::info_span!(
            "review.capture-side",
            side = "base",
            status = "error",
            views = tracing::field::Empty,
            uncaptured_views = tracing::field::Empty,
            retained_bytes = tracing::field::Empty,
            encoded_bytes = tracing::field::Empty,
            path = "private path"
        );
        span.record("views", 3u64);
        span.record("uncaptured_views", 2u64);
        span.record("retained_bytes", 128u64);
        span.record("encoded_bytes", 64u64);
        span.record("status", "ok");
    });
    assert_eq!(records.len(), 4);
    assert_eq!(records[0]["event"], "start");
    assert_eq!(records[0]["side"], "base");
    assert_eq!(records[1]["event"], "counts");
    assert_eq!(records[1]["views"], 3);
    assert_eq!(records[1]["uncapturedViews"], 2);
    assert_eq!(records[1]["retainedBytes"], 128);
    assert_eq!(records[1]["encodedBytes"], 64);
    assert_eq!(records[2]["stage"], "render.cache");
    assert_eq!(records[2]["restores"], 0);
    assert_eq!(records[2]["restoreFailures"], 0);
    assert!(records[2].get("views").is_none());
    assert_eq!(records[3]["status"], "ok");
    assert!(records[0].get("views").is_none());
    assert!(records[3].get("views").is_none());
    assert!(records[0].get("uncapturedViews").is_none());
    assert!(records[3].get("uncapturedViews").is_none());
    assert!(
        records
            .iter()
            .all(|record| record.get("uncaptured_views").is_none())
    );
    assert!(records.iter().all(|record| record.get("path").is_none()));
}

#[test]
fn empty_base_capture_emits_successful_zero_view_counts() {
    let records = capture(|| {
        let engine = Engine {
            moves: Arc::new(Unimock::new(())),
            css: Arc::new(MemoryParsedCss::new(1024)),
        };
        let before = Arc::new(Unimock::new((
            RenderGenerationMock::comparison_capture
                .next_call(matching!())
                .returns(None),
            RenderGenerationMock::collect_comparison
                .next_call(matching!(_))
                .returns(Ok(RenderSummary::default())),
            RenderGenerationMock::resource_routes
                .next_call(matching!())
                .returns(vec![]),
        )));
        let after = Arc::new(Unimock::new(
            RenderGenerationMock::render_all
                .next_call(matching!())
                .returns(Err(GraphError::Runtime {
                    source: RuntimeDiagnostic {
                        code: RuntimeCode::Cancelled,
                        message: MessageText::from(fixed!("stop after capture")),
                    },
                })),
        ));
        let request = ComparisonRequest {
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            catalogue_identity: "b".repeat(64),
        };
        let before = engine.capture_base(before).unwrap();
        assert!(engine.compare_prepared(&request, before, after).is_err());
    });
    let records: Vec<_> = records
        .iter()
        .filter(|record| record["stage"] == "review.capture-side")
        .collect();
    assert_eq!(records.len(), 3);
    assert!(records.iter().all(|record| record["side"] == "base"));
    assert_eq!(records[0]["event"], "start");
    assert_eq!(records[1]["event"], "counts");
    assert_eq!(records[1]["views"], 0);
    assert_eq!(records[1]["uncapturedViews"], 0);
    assert_eq!(records[1]["encodedBytes"], 0);
    assert!(records[1]["retainedBytes"].as_u64().unwrap() > 0);
    assert_eq!(records[2]["event"], "end");
    assert_eq!(records[2]["status"], "ok");
}

#[test]
fn reused_full_partial_and_zero_captures_count_uncaptured_base_views() {
    for views in [0, 2, 4] {
        let records = capture(|| {
            let plans: BTreeMap<_, _> = (0..4)
                .map(|entry| {
                    let route = format!("{entry}/index.html");
                    (
                        route.clone(),
                        DocumentPlan {
                            route,
                            resource_key: "resources".into(),
                            key: key(NodeKind::Document, &[b"test"]),
                            entry,
                            viewport: None,
                            color_scheme: ColorScheme::Light,
                            stylesheets: vec![],
                        },
                    )
                })
                .collect();
            let source = Arc::new(Unimock::new(
                RenderGenerationMock::plans
                    .next_call(matching!())
                    .returns(plans),
            ));
            let before = Arc::new(Unimock::new(
                RenderGenerationMock::comparison_capture
                    .next_call(matching!())
                    .returns(Some(ComparisonCapture {
                        source,
                        views,
                        retained_bytes: 128,
                        encoded_bytes: 64,
                    })),
            ));
            let after = Arc::new(Unimock::new(
                RenderGenerationMock::render_all
                    .next_call(matching!())
                    .returns(Err(GraphError::Runtime {
                        source: RuntimeDiagnostic {
                            code: RuntimeCode::Cancelled,
                            message: MessageText::from(fixed!("stop after capture reuse")),
                        },
                    })),
            ));
            let engine = Engine {
                moves: Arc::new(Unimock::new(())),
                css: Arc::new(MemoryParsedCss::new(1024)),
            };
            let request = ComparisonRequest {
                base_ref: "base".into(),
                base_commit: "a".repeat(40),
                catalogue_identity: "b".repeat(64),
            };
            let before = engine.capture_base(before).unwrap();
            assert!(engine.compare_prepared(&request, before, after).is_err());
        });
        let records: Vec<_> = records
            .iter()
            .filter(|record| record["stage"] == "review.capture-side")
            .collect();
        assert_eq!(records.len(), 3);
        assert_eq!(records[1]["event"], "counts");
        assert_eq!(records[1]["side"], "base");
        assert_eq!(records[1]["views"], views);
        assert_eq!(records[1]["uncapturedViews"], 4 - views);
        assert_eq!(records[1]["retainedBytes"], 128);
        assert_eq!(records[1]["encodedBytes"], 64);
        assert_eq!(records[2]["status"], "ok");
    }
}
