//! Build loops use documented waits and remain idle without configuration.

use std::future;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::poll;
use mkc_publications::build_reconciliation::BuildReconcilerMock;
use mkc_publications::build_worker::service::{BuildClaim, BuildShutdown, BuildWorkerMock};
use tokio::sync::{Notify, oneshot};
use unimock::{MockFn, Unimock, matching};

use crate::build_runtime::{BuildReconciliationLoop, BuildWorkerLoop};
use crate::check_runtime::CheckClockMock;
use crate::github_runtime::WorkerLoop;
use crate::worker_intervals::WorkerIntervals;

#[tokio::test]
async fn shutdown_stops_claiming_after_an_in_flight_claim_returns() {
    let shutdown = BuildShutdown::default();
    let stop = shutdown.clone();
    let calls = Arc::new(AtomicUsize::new(0));
    let claimed = calls.clone();
    let worker = Unimock::new(
        BuildWorkerMock::claim
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let index = claimed.fetch_add(1, Ordering::SeqCst);
                stop.request();
                Ok(if index == 0 {
                    BuildClaim::Handled
                } else {
                    BuildClaim::Idle
                })
            })),
    );
    let polling = BuildWorkerLoop {
        worker: Some(Arc::new(worker)),
        clock: Arc::new(Unimock::new(())),
        interval: WorkerIntervals::default().build_claim,
        shutdown: shutdown.clone(),
    };
    polling.run().await;
    assert!(shutdown.requested());
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[tokio::test(start_paused = true)]
async fn shutdown_finishes_within_its_budget_when_a_claim_is_blocked() {
    let shutdown = BuildShutdown::default();
    let entered = Arc::new(Notify::new());
    let claiming = entered.clone();
    let (release, blocked) = oneshot::channel::<()>();
    let blocked = Mutex::new(Some(blocked));
    let worker = Unimock::new(
        BuildWorkerMock::claim
            .some_call(matching!())
            .answers_arc(Arc::new(move |_| {
                claiming.notify_one();
                if let Some(blocked) = blocked.lock().ok().and_then(|mut slot| slot.take()) {
                    let _ = blocked.blocking_recv();
                }
                Ok(BuildClaim::Handled)
            })),
    )
    .no_verify_in_drop();
    let polling = BuildWorkerLoop {
        worker: Some(Arc::new(worker)),
        clock: Arc::new(Unimock::new(())),
        interval: WorkerIntervals::default().build_claim,
        shutdown: shutdown.clone(),
    };
    let running = polling.run();
    tokio::pin!(running);
    tokio::select! {
        () = entered.notified() => {},
        () = &mut running => panic!("the claim must remain active before shutdown"),
    }
    shutdown.request();
    assert!(poll!(running.as_mut()).is_pending());
    tokio::time::advance(Duration::from_secs(15)).await;
    assert!(poll!(running.as_mut()).is_ready());
    let _ = release.send(());
}

#[tokio::test]
async fn idle_build_loop_waits_two_seconds() {
    let worker = Unimock::new(
        BuildWorkerMock::claim
            .some_call(matching!())
            .returns(Ok(BuildClaim::Idle)),
    );
    let clock = Unimock::new(CheckClockMock::sleep.some_call(matching!(_)).answers(
        &|_, duration| {
            assert_eq!(duration, Duration::from_secs(2));
            Box::pin(future::pending())
        },
    ));
    let polling: &dyn WorkerLoop = &BuildWorkerLoop {
        worker: Some(Arc::new(worker)),
        clock: Arc::new(clock),
        interval: WorkerIntervals::default().build_claim,
        shutdown: BuildShutdown::default(),
    };
    assert!(
        tokio::time::timeout(Duration::from_millis(100), polling.run())
            .await
            .is_err()
    );
}

#[tokio::test]
async fn reconciliation_runs_on_each_replica_every_five_minutes() {
    let reconciler = Unimock::new(
        BuildReconcilerMock::reconcile
            .some_call(matching!())
            .returns(Ok(0)),
    );
    let clock = Unimock::new(CheckClockMock::sleep.some_call(matching!(_)).answers(
        &|_, duration| {
            assert_eq!(duration, Duration::from_secs(300));
            Box::pin(future::pending())
        },
    ));
    let polling: &dyn WorkerLoop = &BuildReconciliationLoop {
        reconciler: Some(Arc::new(reconciler)),
        clock: Arc::new(clock),
    };
    assert!(
        tokio::time::timeout(Duration::from_millis(30), polling.run())
            .await
            .is_err()
    );
}

#[tokio::test]
async fn absent_builds_run_neither_loop_nor_clock() {
    let polling: &dyn WorkerLoop = &BuildWorkerLoop {
        worker: None,
        clock: Arc::new(Unimock::new(())),
        interval: WorkerIntervals::default().build_claim,
        shutdown: BuildShutdown::default(),
    };
    assert!(
        tokio::time::timeout(Duration::from_millis(20), polling.run())
            .await
            .is_err()
    );
    let polling: &dyn WorkerLoop = &BuildReconciliationLoop {
        reconciler: None,
        clock: Arc::new(Unimock::new(())),
    };
    assert!(
        tokio::time::timeout(Duration::from_millis(20), polling.run())
            .await
            .is_err()
    );
}
