//! Mid-run cancellation, supersession, reclaim and renewal ownership.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::sync::Notify;

use mkc_build_interface::outcome::BuildStep;
use mkc_build_interface::runner::{BuildRunResult, BuildRunnerMock};
use mkc_domain::values::Plan;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::build::BuildsMock;
use mkc_store_interface::build_state::{self, BuildState};
use mkc_store_interface::error::Error;
use unimock::{MockFn, Unimock, matching};

use crate::build_worker::service::{BuildClaim, BuildLeaseClockMock, BuildShutdown};
use crate::tests::build_fixtures::*;

use super::support::{clock, start_queries, worker};

struct RunDrop(Arc<AtomicBool>);

impl Drop for RunDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

#[tokio::test]
async fn lost_renewal_detaches_only_a_continuing_publish_attempt() {
    for (scenario, local_step, should_detach) in [
        ("superseded", BuildStep::Publish, false),
        ("cancelled", BuildStep::Publish, false),
        ("deleted", BuildStep::Publish, false),
        ("replaced", BuildStep::Publish, false),
        ("taken over", BuildStep::Publish, true),
        ("expired", BuildStep::Publish, true),
        ("unreadable", BuildStep::Publish, true),
        ("unreadable", BuildStep::Install, false),
    ] {
        let mut current = build(BuildState::Running);
        current.attempt_operation_id = Some(LEASE);
        current.step = Some(build_state::BuildStep::Publish);
        current.sandbox_provider_ref = Some("test-sandbox".into());
        let observed = match scenario {
            "superseded" => {
                current.state = BuildState::Superseded;
                Ok(Some(current))
            }
            "cancelled" => {
                current.state = BuildState::Cancelled;
                Ok(Some(current))
            }
            "deleted" => Ok(None),
            "replaced" => {
                current.attempt_operation_id = Some(OPERATION);
                Ok(Some(current))
            }
            "taken over" => {
                current.lease_token = Some(OPERATION);
                Ok(Some(current))
            }
            "expired" => {
                current.lease_expires_at = Some(now());
                Ok(Some(current))
            }
            _ => Err(Error::internal_message("build state unavailable")),
        };
        let queries = Unimock::new((
            eligibility(
                Some(project()),
                Some(repository()),
                Some(installation()),
                Plan::Free,
            ),
            start_queries(),
            BuildsMock::record_build_sandbox
                .some_call(matching!(_, _, _, _))
                .returns(Ok(true)),
            BuildsMock::set_build_step
                .some_call(matching!(_, _, _, _))
                .returns(Ok(true)),
            BuildsMock::build
                .some_call(matching!(&PROJECT, &BUILD))
                .returns(observed),
            BuildsMock::renew_build
                .some_call(matching!(_, _, _, _))
                .answers(&|_, id, lease, clock, duration| {
                    assert_eq!(id, BUILD);
                    assert_eq!(lease, LEASE);
                    assert_eq!(clock.now(), now());
                    assert_eq!(duration, chrono::Duration::minutes(2));
                    Ok(false)
                }),
        ));
        let credentials = Unimock::new(
            TokensMock::repository_read
                .each_call(matching!(_, _))
                .answers(&|_, _, _| Ok(Secret::new("scoped".into()))),
        );
        let entered = Arc::new(Notify::new());
        let stopped = Arc::new(AtomicBool::new(false));
        let detached = Arc::new(AtomicBool::new(false));
        let runner_detached = detached.clone();
        let runner_entered = entered.clone();
        let runner_stopped = stopped.clone();
        let runner = Unimock::new(
            BuildRunnerMock::run_detachable
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, request, sink, control| {
                    let entered = runner_entered.clone();
                    let guard = RunDrop(runner_stopped.clone());
                    let detached = runner_detached.clone();
                    Box::pin(async move {
                        let _guard = guard;
                        sink.sandbox_acquired(request.attempt_operation_id, "test-sandbox")
                            .await
                            .unwrap();
                        sink.step_started(request.attempt_operation_id, local_step)
                            .await
                            .unwrap();
                        entered.notify_one();
                        control.detach_requested().await;
                        detached.store(true, Ordering::SeqCst);
                        BuildRunResult::Detached
                    })
                })),
        );
        let clock = Unimock::new(
            BuildLeaseClockMock::sleep
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, duration| {
                    assert_eq!(duration.as_secs(), 30);
                    let entered = entered.clone();
                    Box::pin(async move { entered.notified().await })
                })),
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
        assert!(
            stopped.load(Ordering::SeqCst),
            "{scenario} at {local_step:?}"
        );
        assert_eq!(
            detached.load(Ordering::SeqCst),
            should_detach,
            "{scenario} at {local_step:?}"
        );
    }
}

#[tokio::test]
async fn cancellation_or_a_new_lease_before_finalization_cannot_be_overwritten() {
    for cancelled in [true, false] {
        let mut running = build(BuildState::Running);
        if cancelled {
            running.state = BuildState::Cancelled;
        } else {
            running.lease_token = Some(uuid::Uuid::nil());
        }
        let queries = Unimock::new((
            eligibility(
                Some(project()),
                Some(repository()),
                Some(installation()),
                Plan::Free,
            ),
            start_queries(),
            BuildsMock::build
                .some_call(matching!(_, _))
                .returns(Ok(Some(running))),
        ));
        let credentials = Unimock::new(
            TokensMock::repository_read
                .some_call(matching!(_, _))
                .returns(Ok(Secret::new("scoped".into()))),
        );
        let runner = Unimock::new(
            BuildRunnerMock::run_detachable
                .some_call(matching!(_, _, _))
                .answers(&|_, _, _, _| {
                    Box::pin(async {
                        BuildRunResult::Finished(
                            mkc_build_interface::outcome::BuildOutcome::Completed,
                        )
                    })
                }),
        );
        let worker = worker(queries, Arc::new(credentials), Arc::new(runner), clock(), 4);
        let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
            panic!("attempt required");
        };
        worker
            .execute(*attempt, BuildShutdown::default())
            .await
            .unwrap();
    }
}

#[tokio::test]
async fn shutdown_drops_an_install_run_and_leaves_its_lease_to_expire() {
    let queries = Unimock::new((
        eligibility(
            Some(project()),
            Some(repository()),
            Some(installation()),
            Plan::Free,
        ),
        start_queries(),
        BuildsMock::record_build_sandbox
            .some_call(matching!(_, _, _, _))
            .returns(Ok(true)),
        BuildsMock::set_build_step
            .some_call(matching!(_, _, _, _))
            .returns(Ok(true)),
    ));
    let credentials = Unimock::new(
        TokensMock::repository_read
            .some_call(matching!(1, 100))
            .returns(Ok(Secret::new("scoped".into()))),
    );
    let entered = Arc::new(Notify::new());
    let installing = entered.clone();
    let stopped = Arc::new(AtomicBool::new(false));
    let detached = Arc::new(AtomicBool::new(false));
    let runner_detached = detached.clone();
    let guard = stopped.clone();
    let runner = Unimock::new(
        BuildRunnerMock::run_detachable
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, request, sink, control| {
                let installing = installing.clone();
                let guard = RunDrop(guard.clone());
                let detached = runner_detached.clone();
                Box::pin(async move {
                    let _guard = guard;
                    sink.sandbox_acquired(request.attempt_operation_id, "test-sandbox")
                        .await
                        .unwrap();
                    sink.step_started(request.attempt_operation_id, BuildStep::Install)
                        .await
                        .unwrap();
                    installing.notify_one();
                    control.detach_requested().await;
                    detached.store(true, Ordering::SeqCst);
                    BuildRunResult::Detached
                })
            })),
    );
    let worker = worker(queries, Arc::new(credentials), Arc::new(runner), clock(), 1);
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("attempt required")
    };
    let shutdown = BuildShutdown::default();
    let execution = worker.execute(*attempt, shutdown.clone());
    tokio::pin!(execution);
    tokio::select! {
        result = &mut execution => panic!("install must be active before shutdown: {result:?}"),
        () = entered.notified() => {},
    }
    shutdown.request();
    execution.await.unwrap();
    assert!(stopped.load(Ordering::SeqCst));
    assert!(!detached.load(Ordering::SeqCst));
}
