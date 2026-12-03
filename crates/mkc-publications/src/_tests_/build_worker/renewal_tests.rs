//! A successful renewal keeps execution alive until a later fence loss.

use std::future;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::TimeDelta;
use mkc_auth::runtime::RuntimeMock;
use mkc_build_interface::runner::BuildRunnerMock;
use mkc_domain::values::Plan;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::build::BuildsMock;
use mkc_store_interface::error::Error;
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use crate::build_worker::service::{
    BuildClaim, BuildLeaseClockMock, BuildShutdown, BuildWorkerConfig, BuildWorkerFactory,
    DatabaseBuildWorkerFactory,
};
use crate::tests::build_fixtures::*;

use super::support::{start_queries, worker};

struct RunDrop(Arc<AtomicBool>);

impl Drop for RunDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

#[tokio::test(start_paused = true)]
async fn a_missed_renewal_stops_at_expiry_before_the_next_tick() {
    let current = Arc::new(Mutex::new(now()));
    let after_error = current.clone();
    let runtime_time = current.clone();
    let queries = Unimock::new((
        eligibility(
            Some(project()),
            Some(repository()),
            Some(installation()),
            Plan::Free,
        ),
        start_queries(),
        BuildsMock::renew_build
            .some_call(matching!(_, _, _, _))
            .answers_arc(Arc::new(move |_, _, _, clock, _| {
                assert_eq!(clock.now(), now());
                *after_error.lock().unwrap() = now() + TimeDelta::seconds(119);
                Err(Error::internal_message("renewal unavailable"))
            })),
        BuildsMock::build
            .some_call(matching!(&PROJECT, &BUILD))
            .returns(Ok(None)),
    ));
    let runtime = Unimock::new((
        RuntimeMock::now
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| *runtime_time.lock().unwrap())),
        RuntimeMock::id.each_call(matching!()).returns(LEASE),
        RuntimeMock::secret
            .some_call(matching!())
            .returns(Ok("a".repeat(64))),
    ));
    let runner_ready = Arc::new(Notify::new());
    let entered = runner_ready.clone();
    let stopped = Arc::new(AtomicBool::new(false));
    let guard = stopped.clone();
    let runner = Unimock::new(
        BuildRunnerMock::run_detachable
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                let guard = RunDrop(guard.clone());
                let entered = entered.clone();
                Box::pin(async move {
                    let _guard = guard;
                    entered.notify_one();
                    future::pending().await
                })
            })),
    );
    let retry_wait = Arc::new(Notify::new());
    let waiting = retry_wait.clone();
    let clock = Unimock::new((
        BuildLeaseClockMock::sleep
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, duration| {
                assert_eq!(duration, Duration::from_secs(30));
                let runner_ready = runner_ready.clone();
                Box::pin(async move { runner_ready.notified().await })
            })),
        BuildLeaseClockMock::sleep
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, duration| {
                assert_eq!(duration, Duration::from_secs(30));
                waiting.notify_one();
                Box::pin(future::pending())
            })),
    ));
    let credentials = Unimock::new(
        TokensMock::repository_read
            .some_call(matching!(1, 100))
            .returns(Ok(Secret::new("scoped".into()))),
    );
    let worker = DatabaseBuildWorkerFactory {
        transactions: transactions(queries),
        runtime: Arc::new(runtime),
        credentials: Arc::new(credentials),
        runner: Arc::new(runner),
        clock: Arc::new(clock),
    }
    .create(BuildWorkerConfig {
        api_origin: "https://api.example.com".into(),
        per_process: 1,
    });
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("attempt required")
    };
    let execution = worker.execute(*attempt, BuildShutdown::default());
    tokio::pin!(execution);
    tokio::select! {
        result = &mut execution => panic!("a missed renewal must keep the runner active: {result:?}"),
        () = retry_wait.notified() => {},
    }
    assert!(!stopped.load(Ordering::SeqCst));
    *current.lock().unwrap() = now() + TimeDelta::minutes(2);
    tokio::time::advance(Duration::from_secs(1)).await;
    tokio::time::timeout(Duration::from_secs(10), execution)
        .await
        .unwrap()
        .unwrap();
    assert!(stopped.load(Ordering::SeqCst));
}

#[tokio::test]
async fn a_missed_renewal_allows_the_next_renewal_before_lease_loss() {
    let renewals = Arc::new(AtomicUsize::new(0));
    let count = renewals.clone();
    let queries = Unimock::new((
        eligibility(
            Some(project()),
            Some(repository()),
            Some(installation()),
            Plan::Free,
        ),
        start_queries(),
        BuildsMock::renew_build
            .each_call(matching!(_, _, _, _))
            .answers_arc(Arc::new(move |_, id, lease, clock, duration| {
                assert_eq!((id, lease), (BUILD, LEASE));
                assert_eq!(clock.now(), now());
                assert_eq!(duration, chrono::Duration::minutes(2));
                match count.fetch_add(1, Ordering::SeqCst) {
                    0 => Err(Error::internal_message("renewal unavailable")),
                    1 => Ok(true),
                    _ => Ok(false),
                }
            }))
            .n_times(3),
        BuildsMock::build
            .some_call(matching!(&PROJECT, &BUILD))
            .returns(Ok(None)),
    ));
    let entered = Arc::new(Notify::new());
    let runner_entered = entered.clone();
    let stopped = Arc::new(AtomicBool::new(false));
    let runner_stopped = stopped.clone();
    let runner = Unimock::new(
        BuildRunnerMock::run_detachable
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                let entered = runner_entered.clone();
                let guard = RunDrop(runner_stopped.clone());
                Box::pin(async move {
                    let _guard = guard;
                    entered.notify_one();
                    future::pending().await
                })
            })),
    );
    let waits = AtomicUsize::new(0);
    let clock = Unimock::new(
        BuildLeaseClockMock::sleep
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, duration| {
                assert_eq!(duration.as_secs(), 30);
                let entered = entered.clone();
                let first = waits.fetch_add(1, Ordering::SeqCst) == 0;
                Box::pin(async move {
                    if first {
                        entered.notified().await;
                    }
                })
            }))
            .n_times(3),
    );
    let credentials = Unimock::new(
        TokensMock::repository_read
            .some_call(matching!(1, 100))
            .returns(Ok(Secret::new("scoped".into()))),
    );
    let worker = worker(
        queries,
        Arc::new(credentials),
        Arc::new(runner),
        Arc::new(clock),
        4,
    );
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("attempt required");
    };
    worker
        .execute(*attempt, BuildShutdown::default())
        .await
        .unwrap();
    assert_eq!(renewals.load(Ordering::SeqCst), 3);
    assert!(stopped.load(Ordering::SeqCst));
}
