//! Mid-run cancellation, supersession, reclaim and renewal ownership.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::sync::Notify;

use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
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
    for (scenario, local_step, launched, should_detach, should_destroy) in [
        ("superseded", BuildStep::Publish, true, false, true),
        ("cancelled", BuildStep::Publish, true, false, true),
        ("deleted", BuildStep::Publish, true, false, true),
        ("replaced", BuildStep::Publish, true, false, true),
        ("taken over", BuildStep::Publish, true, true, false),
        ("expired", BuildStep::Publish, true, true, false),
        ("prelaunch", BuildStep::Publish, false, false, false),
        ("unreadable", BuildStep::Publish, true, true, false),
        ("unreadable", BuildStep::Install, false, false, false),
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
            "expired" | "prelaunch" => {
                current.lease_expires_at = Some(now());
                Ok(Some(current))
            }
            _ => Err(Error::internal_message("build state unavailable")),
        };
        let queries = (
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
        );
        let queries = if launched {
            Unimock::new((
                queries,
                BuildsMock::record_publish_launch_intent
                    .some_call(matching!(_, _, _))
                    .returns(Ok(true)),
            ))
        } else {
            Unimock::new(queries)
        };
        let credentials = Unimock::new(
            TokensMock::repository_read
                .each_call(matching!(_, _))
                .answers(&|_, _, _| Ok(Secret::new("scoped".into()))),
        );
        let entered = Arc::new(Notify::new());
        let stopped = Arc::new(AtomicBool::new(false));
        let detached = Arc::new(AtomicBool::new(false));
        let destroyed = Arc::new(AtomicBool::new(false));
        let runner_destroyed = destroyed.clone();
        let runner_detached = detached.clone();
        let runner_entered = entered.clone();
        let runner_stopped = stopped.clone();
        let run = BuildRunnerMock::run_detachable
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
                    if launched {
                        control.publish_launch_intended().await.unwrap();
                    }
                    entered.notify_one();
                    control.detach_requested().await;
                    detached.store(true, Ordering::SeqCst);
                    BuildRunResult::Finished(BuildOutcome::UnsupportedMoklyVersion)
                })
            }));
        let runner = if should_destroy {
            Unimock::new((
                run,
                BuildRunnerMock::destroy_retained_sandbox
                    .some_call(matching!(_, _, _))
                    .answers_arc(Arc::new(move |_, id, operation, reference| {
                        assert_eq!(
                            (id, operation, reference.as_str()),
                            (BUILD.0, LEASE, "test-sandbox")
                        );
                        runner_destroyed.store(true, Ordering::SeqCst);
                        Box::pin(async {})
                    })),
            ))
        } else {
            Unimock::new(run)
        };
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
        assert_eq!(
            destroyed.load(Ordering::SeqCst),
            should_destroy,
            "{scenario}"
        );
    }
}

#[tokio::test]
async fn shutdown_requeues_checkout_and_install_after_dropping_the_run() {
    for step in [BuildStep::Checkout, BuildStep::Install] {
        assert_shutdown_requeues(step).await;
    }
}

async fn assert_shutdown_requeues(step: BuildStep) {
    let stopped = Arc::new(AtomicBool::new(false));
    let was_dropped = stopped.clone();
    let requeued = Arc::new(AtomicBool::new(false));
    let did_requeue = requeued.clone();
    let requeued_before_destroy = requeued.clone();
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
        BuildsMock::requeue_stopped_build
            .some_call(matching!(&BUILD, &LEASE, _))
            .answers_arc(Arc::new(move |_, _, _, clock| {
                assert!(was_dropped.load(Ordering::SeqCst));
                assert_eq!(clock.now(), now());
                did_requeue.store(true, Ordering::SeqCst);
                Ok(true)
            })),
    ));
    let credentials = Unimock::new(
        TokensMock::repository_read
            .some_call(matching!(1, 100))
            .returns(Ok(Secret::new("scoped".into()))),
    );
    let entered = Arc::new(Notify::new());
    let running = entered.clone();
    let detached = Arc::new(AtomicBool::new(false));
    let runner_detached = detached.clone();
    let guard = stopped.clone();
    let runner = Unimock::new((
        BuildRunnerMock::run_detachable
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, request, sink, control| {
                let running = running.clone();
                let guard = RunDrop(guard.clone());
                let detached = runner_detached.clone();
                Box::pin(async move {
                    let _guard = guard;
                    sink.sandbox_acquired(request.attempt_operation_id, "test-sandbox")
                        .await
                        .unwrap();
                    sink.step_started(request.attempt_operation_id, step)
                        .await
                        .unwrap();
                    running.notify_one();
                    control.detach_requested().await;
                    detached.store(true, Ordering::SeqCst);
                    BuildRunResult::Detached
                })
            })),
        BuildRunnerMock::destroy_retained_sandbox
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, id, operation, reference| {
                assert_eq!(
                    (id, operation, reference.as_str()),
                    (BUILD.0, LEASE, "test-sandbox")
                );
                assert!(requeued_before_destroy.load(Ordering::SeqCst));
                Box::pin(async {})
            })),
    ));
    let worker = worker(queries, Arc::new(credentials), Arc::new(runner), clock(), 1);
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("attempt required")
    };
    let shutdown = BuildShutdown::default();
    let execution = worker.execute(*attempt, shutdown.clone());
    tokio::pin!(execution);
    tokio::select! {
        result = &mut execution => panic!("{step:?} must be active before shutdown: {result:?}"),
        () = entered.notified() => {},
    }
    shutdown.request();
    execution.await.unwrap();
    assert!(stopped.load(Ordering::SeqCst));
    assert!(!detached.load(Ordering::SeqCst));
    assert!(requeued.load(Ordering::SeqCst));
}
