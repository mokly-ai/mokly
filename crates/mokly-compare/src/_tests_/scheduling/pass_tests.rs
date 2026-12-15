//! Comparison planning and closing preserve today's pairing, output, and trace.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_test_support::capture::Trace;

use crate::comparison::Engine;
use crate::comparison_types::{Comparison, ComparisonRequest, ViewKey};
use crate::moves::Detector;

use super::mixed_fixture;

fn engine() -> Engine {
    Engine {
        moves: Arc::new(Detector),
        css: Arc::new(MemoryParsedCss::new(65536)),
    }
}

fn request() -> ComparisonRequest {
    ComparisonRequest {
        base_ref: "base".into(),
        base_commit: "b".repeat(40),
        catalogue_identity: "a".repeat(64),
    }
}

#[test]
fn pre_pass_keeps_pairing_order_moves_and_indexed_routes() {
    let before = mixed_fixture::generation(false, false);
    let after = mixed_fixture::generation(true, false);
    let engine = engine();
    let plan = engine.plan_comparison([&before, &after]).unwrap();
    let pairs: Vec<_> = plan
        .pairing
        .entries
        .iter()
        .map(|pair| (pair.before, pair.after, pair.moved))
        .collect();
    assert_eq!(
        pairs,
        [
            (Some(0), Some(0), false),
            (Some(1), Some(1), false),
            (Some(2), Some(2), false),
            (Some(5), Some(5), false),
            (Some(3), Some(3), true),
            (Some(4), None, false),
            (None, Some(4), false),
        ]
    );
    assert_eq!(
        plan.pairing
            .moves
            .iter()
            .map(|pair| (pair.kind, pair.path.as_str(), pair.previous_path.as_str()))
            .collect::<Vec<_>>(),
        [(EntryKind::Screen, "moved", "old")]
    );
    assert_eq!(
        plan.paths,
        BTreeMap::from(
            [
                ("changed", "changed"),
                ("ignored", "ignored"),
                ("old", "moved"),
                ("stable", "stable"),
                ("styled", "styled"),
            ]
            .map(|(before, after)| (before.to_owned(), after.to_owned()))
        )
    );
    let key = ViewKey {
        viewport: Some(Viewport::Desktop),
        color_scheme: ColorScheme::Dark,
    };
    assert_eq!(plan.plans[0][&3][&key].route, "old/3.html");
    assert_eq!(plan.plans[1][&3][&key].route, "moved/3.html");
    let result = engine
        .compare_prepared(&request(), before.clone(), after.clone())
        .unwrap();
    assert_eq!(
        result
            .pairing
            .paths(&before.catalogue().model, &after.catalogue().model),
        plan.paths
    );
}

#[test]
fn post_pass_finishes_the_review_snapshot_counts_and_comparison_span() {
    let trace = Trace::default();
    let result = trace
        .in_scope(|| {
            engine().compare_prepared(
                &request(),
                mixed_fixture::generation(false, false),
                mixed_fixture::generation(true, false),
            )
        })
        .unwrap();
    assert_eq!(
        result.snapshot.changed_entries,
        ["added", "changed", "moved", "removed", "styled"]
    );
    assert_eq!(result.review.base_commit, "b".repeat(40));
    assert_eq!(result.snapshot.base_ref, "base");
    assert_eq!(result.review.schema_version, 8);
    assert_eq!(result.warnings.len(), 24);
    assert_eq!(
        (
            result.counts.changes,
            result.counts.moved,
            result.counts.ignored_only
        ),
        (5, 1, 1)
    );
    let spans = trace.closed("review.compare-views");
    assert_eq!(spans.len(), 1);
    assert_eq!(
        spans[0].fields,
        BTreeMap::from(
            [
                ("status", "ok"),
                ("views", "28"),
                ("admitted_views", "0"),
                ("unchanged", "11"),
                ("changed", "13"),
                ("ignored_only", "4"),
            ]
            .map(|(field, value)| (field.to_owned(), value.to_owned()))
        )
    );
}
