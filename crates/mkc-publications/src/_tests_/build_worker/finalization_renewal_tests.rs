//! Lease renewal stays active until the blocking finalizer settles.

use std::future::poll_fn;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::runner::{BuildRunResult, BuildRunnerMock};
use mkc_domain::values::Plan;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::build::BuildsMock;
use mkc_store_interface::build_state::BuildState;
use tokio::sync::{Notify, oneshot};
use tokio::time::{advance, sleep};
use unimock::{MockFn, Unimock, matching};

use crate::build_worker::service::{BuildClaim, BuildLeaseClockMock, BuildShutdown};
use crate::tests::build_fixtures::*;

use super::support::{expiration, start_queries, worker};

#[tokio::test(start_paused = true)]
async fn a_blocked_finalization_renews_and_waits_for_its_commit_after_lease_loss() {
    for renewed in [true, false] {
        let mut running = build(BuildState::Running);
        running.publication_id = Some(publication().id);
        let entered = Arc::new(Notify::new());
        let renewal = Arc::new(Notify::new());
        let (release, blocked) = oneshot::channel::<()>();
        let blocked = Mutex::new(Some(blocked));
        let finalizer_entered = entered.clone();
        let renewal_observed = renewal.clone();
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
            BuildsMock::record_publish_launch_intent
                .some_call(matching!(_, _, _))
                .returns(Ok(true)),
            BuildsMock::build
                .some_call(matching!(&PROJECT, &BUILD))
                .returns(Ok(Some(running))),
            BuildsMock::finish_build
                .some_call(matching!(&BUILD, _, _))
                .answers_arc(Arc::new(move |_, _, _, _| {
                    finalizer_entered.notify_one();
                    Ok(blocked
                        .lock()
                        .unwrap()
                        .take()
                        .unwrap()
                        .blocking_recv()
                        .is_ok())
                })),
            BuildsMock::renew_build
                .some_call(matching!(&BUILD, &LEASE, _, _))
                .answers_arc(Arc::new(move |_, _, _, clock, _| {
                    assert_eq!(clock.now(), now());
                    renewal_observed.notify_one();
                    Ok(renewed)
                })),
            expiration(),
        ));
        let credentials = Unimock::new(
            TokensMock::repository_read
                .some_call(matching!(1, 100))
                .returns(Ok(Secret::new("scoped".into()))),
        );
        let destroyed = Arc::new(AtomicBool::new(false));
        let cleanup = destroyed.clone();
        let runner = Unimock::new((
            BuildRunnerMock::run_detachable
                .some_call(matching!(_, _, _))
                .answers(&|_, request, sink, control| {
                    Box::pin(async move {
                        let operation = request.attempt_operation_id;
                        sink.sandbox_acquired(operation, "retained").await.unwrap();
                        sink.step_started(operation, BuildStep::Publish)
                            .await
                            .unwrap();
                        control.publish_launch_intended().await.unwrap();
                        BuildRunResult::Finished(BuildOutcome::Completed)
                    })
                }),
            BuildRunnerMock::destroy_retained_sandbox
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, _, _, reference| {
                    assert_eq!(reference, "retained");
                    cleanup.store(true, Ordering::SeqCst);
                    Box::pin(async {})
                })),
        ));
        let ticked = Arc::new(AtomicBool::new(false));
        let tick = ticked.clone();
        let clock = Unimock::new(
            BuildLeaseClockMock::sleep
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, duration| {
                    assert_eq!(duration, Duration::from_secs(30));
                    let tick = tick.clone();
                    Box::pin(async move {
                        sleep(duration).await;
                        tick.store(true, Ordering::SeqCst);
                    })
                })),
        );
        let worker = worker(
            queries,
            Arc::new(credentials),
            Arc::new(runner),
            Arc::new(clock),
            1,
        );
        let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
            panic!("attempt required");
        };
        let execution = worker.execute(*attempt, BuildShutdown::default());
        tokio::pin!(execution);
        tokio::select! {
            result = &mut execution => panic!("finalization must still be pending: {result:?}"),
            () = entered.notified() => {}
        }

        advance(Duration::from_secs(31)).await;
        assert!(
            poll_fn(|context| Poll::Ready(execution.as_mut().poll(context).is_pending())).await
        );
        assert!(
            ticked.load(Ordering::SeqCst),
            "renewal timer was not polled during finalization"
        );
        tokio::select! {
            result = &mut execution => panic!("renewal cannot replace the finalizer result: {result:?}"),
            () = renewal.notified() => {}
        }
        assert!(!destroyed.load(Ordering::SeqCst));
        release.send(()).unwrap();
        execution.await.unwrap();
        assert!(destroyed.load(Ordering::SeqCst));
    }
}
