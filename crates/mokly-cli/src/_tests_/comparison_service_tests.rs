//! The command comparison setup bounds its real engine through the supplied pool.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::ComparisonRequest;
use mokly_compare::error::Error;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use mokly_sidecar::pool::{PoolMock, RootCallBound};
use unimock::{MockFn, Unimock, matching};

use crate::render_counts::{self, CaptureCounts};

#[derive(Debug, PartialEq)]
enum Event {
    Installed(usize),
    Validation(bool),
    Released,
}

struct Bound(Arc<Mutex<Vec<Event>>>);

impl RootCallBound for Bound {}

impl Drop for Bound {
    fn drop(&mut self) {
        self.0.lock().unwrap().push(Event::Released);
    }
}

#[test]
fn one_shot_comparison_bounds_its_pool_during_real_engine_validation() {
    for (capacity, expected) in [(4_usize, 2), (3, 1), (1, 1), (0, 1)] {
        for counted in [false, true] {
            let events = Arc::new(Mutex::new(Vec::new()));
            let installed = events.clone();
            let pool = Unimock::new(
                PoolMock::bound_calls_per_root
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, limit| {
                        installed.lock().unwrap().push(Event::Installed(limit));
                        Box::new(Bound(installed.clone()))
                    })),
            )
            .no_verify_in_drop();
            let before = Unimock::new(
                RenderGenerationMock::capture_parallelism
                    .each_call(matching!())
                    .returns(capacity),
            )
            .no_verify_in_drop();
            let validated = events.clone();
            let after = Unimock::new(
                RenderGenerationMock::render_all
                    .some_call(matching!())
                    .answers_arc(Arc::new(move |_| {
                        let mut events = validated.lock().unwrap();
                        let active = matches!(events.last(), Some(Event::Installed(_)));
                        events.push(Event::Validation(active));
                        Err(GraphError::InputsChanged {
                            path: "/head/invalid.html".into(),
                        })
                    })),
            );
            let counts = counted.then(|| Arc::new(CaptureCounts::new(Arc::new(Unimock::new(())))));
            let comparison = render_counts::comparison(Arc::new(pool), counts);
            let result = comparison.compare_prepared(
                &ComparisonRequest {
                    base_ref: "main".into(),
                    base_commit: "a".repeat(40),
                    catalogue_identity: "b".repeat(64),
                },
                Arc::new(before),
                Arc::new(after),
            );
            assert!(matches!(result, Err(Error::Graph {
                source: GraphError::InputsChanged { path },
            }) if path == Path::new("/head/invalid.html")));
            assert_eq!(
                *events.lock().unwrap(),
                [
                    Event::Installed(expected),
                    Event::Validation(true),
                    Event::Released
                ],
                "capture capacity {capacity}, counted {counted}"
            );
        }
    }
}
