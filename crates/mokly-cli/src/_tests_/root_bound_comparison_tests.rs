//! One-shot comparison bounds cover the inner comparison and no capture calls.

use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_types::{Comparison, ComparisonMock, ComparisonRequest};
use mokly_compare::error::Error;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_sidecar::pool::{PoolMock, RootCallBound};
use unimock::{MockFn, Unimock, matching};

use super::RootBoundComparison;

struct Bound(Arc<AtomicBool>);

impl RootCallBound for Bound {}

impl Drop for Bound {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

fn request() -> ComparisonRequest {
    ComparisonRequest {
        base_ref: "main".into(),
        base_commit: "a".repeat(40),
        catalogue_identity: "b".repeat(64),
    }
}

#[test]
fn compare_prepared_bounds_calls_for_the_inner_comparison_only() {
    let mut observed = Vec::new();
    for capacity in [4_usize, 3, 1, 0] {
        let active = Arc::new(AtomicBool::new(false));
        let installed = Arc::new(Mutex::new(Vec::new()));
        let installs = installed.clone();
        let bound_active = active.clone();
        let pool = Unimock::new(
            PoolMock::bound_calls_per_root
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, limit| {
                    installs.lock().unwrap().push(limit);
                    bound_active.store(true, Ordering::SeqCst);
                    Box::new(Bound(bound_active.clone()))
                })),
        )
        .no_verify_in_drop();
        let during = Arc::new(Mutex::new(Vec::new()));
        let read_during = during.clone();
        let active_after = active.clone();
        let inner = Unimock::new(
            ComparisonMock::compare_prepared
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, request, _, _| {
                    assert_eq!(request.base_ref, "main");
                    read_during
                        .lock()
                        .unwrap()
                        .push(active.load(Ordering::SeqCst));
                    Err(Error::Cancelled)
                })),
        );
        let source = Arc::new(
            Unimock::new(
                RenderGenerationMock::capture_parallelism
                    .each_call(matching!())
                    .returns(capacity),
            )
            .no_verify_in_drop(),
        );
        let comparison = RootBoundComparison {
            inner: Arc::new(inner),
            pool: Arc::new(pool),
        };
        assert!(matches!(
            comparison.compare_prepared(&request(), source.clone(), source),
            Err(Error::Cancelled)
        ));
        observed.push((
            installed.lock().unwrap().clone(),
            during.lock().unwrap().clone(),
            active_after.load(Ordering::SeqCst),
        ));
    }
    assert_eq!(
        observed,
        [
            (vec![2], vec![true], false),
            (vec![1], vec![true], false),
            (vec![1], vec![true], false),
            (vec![1], vec![true], false),
        ]
    );
}

#[test]
fn captures_forward_without_installing_a_root_bound() {
    let installs = Arc::new(Mutex::new(Vec::new()));
    let recorded = installs.clone();
    let pool = Unimock::new(
        PoolMock::bound_calls_per_root
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, limit| {
                recorded.lock().unwrap().push(limit);
                Box::new(())
            })),
    )
    .no_verify_in_drop();
    let comparison = RootBoundComparison {
        pool: Arc::new(pool),
        inner: Arc::new(Unimock::new((
            ComparisonMock::capture_head
                .some_call(matching!(_))
                .answers(&|_, source| Ok(source)),
            ComparisonMock::capture_base
                .some_call(matching!(_))
                .answers(&|_, source| Ok(source)),
        ))),
    };
    let source: Arc<dyn RenderGeneration> = Arc::new(Unimock::new(()));
    assert!(Arc::ptr_eq(
        &source,
        &comparison.capture_head(source.clone()).unwrap()
    ));
    assert!(Arc::ptr_eq(
        &source,
        &comparison.capture_base(source.clone()).unwrap()
    ));
    assert!(installs.lock().unwrap().is_empty());
}

#[test]
fn a_panicking_inner_comparison_releases_the_root_bound() {
    let active = Arc::new(AtomicBool::new(false));
    let bound_active = active.clone();
    let during = Arc::new(AtomicBool::new(false));
    let observed = during.clone();
    let active_during = active.clone();
    let comparison = RootBoundComparison {
        pool: Arc::new(
            Unimock::new(
                PoolMock::bound_calls_per_root
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, _| {
                        bound_active.store(true, Ordering::SeqCst);
                        Box::new(Bound(bound_active.clone()))
                    })),
            )
            .no_verify_in_drop(),
        ),
        inner: Arc::new(Unimock::new(
            ComparisonMock::compare_prepared
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, _, _, _| {
                    observed.store(active_during.load(Ordering::SeqCst), Ordering::SeqCst);
                    panic!("inner comparison panicked")
                })),
        )),
    };
    let source = Arc::new(
        Unimock::new(
            RenderGenerationMock::capture_parallelism
                .each_call(matching!())
                .returns(4_usize),
        )
        .no_verify_in_drop(),
    );
    let panic = catch_unwind(AssertUnwindSafe(|| {
        comparison.compare_prepared(&request(), source.clone(), source)
    }));
    assert_eq!(
        panic.unwrap_err().downcast_ref::<&str>(),
        Some(&"inner comparison panicked")
    );
    assert!(during.load(Ordering::SeqCst));
    assert!(!active.load(Ordering::SeqCst));
}
