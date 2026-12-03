//! Uncaptured views use command-specific preparation and bounded source reads.

use std::sync::Arc;
use std::sync::atomic::Ordering;

use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::error::GraphError;

use crate::comparison::Engine;
use crate::comparison_reuse::{ComparisonReuse, MemoryComparisons};
use crate::comparison_types::ComparisonRequest;
use crate::error::Error;
use crate::moves::Detector;

use super::control::Control;
use super::support::compare;
use super::uncaptured_support::{Kind, Reads, generation};

#[test]
fn uncaptured_documents_are_read_on_comparison_workers() {
    let control = Arc::new(Control {
        rolling: true,
        ..Default::default()
    });
    let reads = Reads::new(false, false);
    let result = compare(
        generation(0, 1, control.clone(), reads.clone()),
        generation(1, 1, control, reads.clone()),
    )
    .unwrap();
    assert_eq!(result.counts.changes, 0);
    let events = reads.events.lock().unwrap();
    assert_eq!(
        events
            .iter()
            .map(|event| (event.side, event.kind))
            .collect::<Vec<_>>(),
        [
            (0, Kind::Document),
            (1, Kind::Document),
            (0, Kind::Closure),
            (1, Kind::Closure)
        ]
    );
    assert!(
        events.iter().all(|event| event.thread != reads.caller),
        "uncaptured documents and closures must run on comparison workers"
    );
}

#[test]
fn uncaptured_reads_share_half_the_capture_capacity_per_side() {
    for (capacity, expected) in [(4, [2, 2]), (3, [1, 1]), (1, [1, 1]), (0, [1, 1])] {
        let control = Arc::new(Control {
            rolling: true,
            capacity: Some(4),
            capture_capacity: Some(capacity),
            ..Default::default()
        });
        let reads = Reads::new(capacity == 4, false);
        let result = compare(
            generation(0, 4, control.clone(), reads.clone()),
            generation(1, 4, control, reads.clone()),
        )
        .unwrap();
        assert_eq!(result.entries[0].documents.len(), 4);
        assert_eq!(
            reads
                .peak
                .each_ref()
                .map(|peak| peak.load(Ordering::SeqCst)),
            expected,
            "each side must overlap its available reads and never exceed half the capture capacity: {capacity}"
        );
        assert_eq!(reads.events.lock().unwrap().len(), 16);
    }
}

#[test]
fn first_view_error_wins_after_a_later_fatal_base_read_runs_on_a_worker() {
    let control = Arc::new(Control {
        rolling: true,
        later_first: true,
        ..Default::default()
    });
    let reads = Reads::new(false, true);
    let error = compare(
        generation(0, 2, control.clone(), reads.clone()),
        generation(1, 2, control.clone(), reads.clone()),
    )
    .unwrap_err();
    assert!(
        matches!(error, Error::Graph { source: GraphError::InputsChanged { path } } if path.to_str() == Some("first-head-0")),
        "the first view must keep error priority"
    );
    let events = reads.events.lock().unwrap();
    assert!(
        events
            .iter()
            .any(|event| event.side == 0 && event.index == 1 && event.thread != reads.caller),
        "the later fatal base read must already have run on a worker"
    );
    assert_eq!(*control.consumed.lock().unwrap(), [0]);
}

#[test]
fn serve_reuse_attempt_reads_uncaptured_views_on_the_calling_thread() {
    let control = Arc::new(Control {
        rolling: true,
        ..Default::default()
    });
    let reads = Reads::new(false, false);
    let attempt = MemoryComparisons::new(1024 * 1024).begin(
        Engine {
            moves: Arc::new(Detector),
            css: Arc::new(MemoryParsedCss::new(4096)),
        },
        None,
    );
    let result = attempt
        .compare_prepared(
            &ComparisonRequest {
                base_ref: "base".into(),
                base_commit: "b".repeat(40),
                catalogue_identity: "a".repeat(64),
            },
            generation(0, 1, control.clone(), reads.clone()),
            generation(1, 1, control, reads.clone()),
        )
        .unwrap();
    assert_eq!(result.counts.changes, 0);
    let events = reads.events.lock().unwrap();
    assert_eq!(events.len(), 4);
    assert!(
        events.iter().all(|event| event.thread == reads.caller),
        "the Serve reuse attempt must keep uncaptured reads on the calling thread"
    );
}
