//! A cancelled hand-off still requeues a run dropped before launch intent.

use std::future::pending;
use std::sync::Arc;
use std::time::Duration;

use mkc_build_interface::outcome::BuildStep;
use mkc_build_interface::runner::BuildRunnerMock;
use mkc_domain::values::Plan;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::build::BuildsMock;
use tokio::sync::Notify;
use tokio::time::timeout;
use unimock::{MockFn, Unimock, matching};

use crate::build_worker::service::{BuildClaim, BuildShutdown};
use crate::tests::build_fixtures::*;

use super::support::{clock, start_queries, worker};

#[tokio::test(start_paused = true)]
async fn a_cancelled_handoff_requeues_publish_preparation_before_launch_intent() {
    let requeued = Arc::new(Notify::new());
    let requeue = requeued.clone();
    let queries = Unimock::new((
        eligibility(
            Some(project()),
            Some(repository()),
            Some(installation()),
            Plan::Free,
        ),
        start_queries(),
        BuildsMock::set_build_step
            .some_call(matching!(&BUILD, &LEASE, _, _))
            .returns(Ok(true)),
        BuildsMock::requeue_stopped_build
            .some_call(matching!(&BUILD, &LEASE, _))
            .answers_arc(Arc::new(move |_, _, _, clock| {
                assert_eq!(clock.now(), now());
                requeue.notify_one();
                Ok(true)
            })),
    ));
    let credentials = Unimock::new(
        TokensMock::repository_read
            .some_call(matching!(1, 100))
            .returns(Ok(Secret::new("scoped".into()))),
    );
    let preparing = Arc::new(Notify::new());
    let prepared = preparing.clone();
    let handing_off = Arc::new(Notify::new());
    let handoff = handing_off.clone();
    let runner = Unimock::new(
        BuildRunnerMock::run_detachable
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, request, sink, control| {
                let prepared = prepared.clone();
                let handoff = handoff.clone();
                Box::pin(async move {
                    sink.step_started(request.attempt_operation_id, BuildStep::Publish)
                        .await
                        .unwrap();
                    prepared.notify_one();
                    control.detach_requested().await;
                    handoff.notify_one();
                    pending().await
                })
            })),
    );
    let worker = worker(queries, Arc::new(credentials), Arc::new(runner), clock(), 1);
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("attempt required")
    };
    let shutdown = BuildShutdown::default();
    {
        let execution = worker.execute(*attempt, shutdown.clone());
        tokio::pin!(execution);
        tokio::select! {
            result = &mut execution => panic!("expected a build preparing publish: {result:?}"),
            () = preparing.notified() => {},
        }
        shutdown.request();
        tokio::select! {
            result = &mut execution => panic!("expected a pending hand-off: {result:?}"),
            () = handing_off.notified() => {},
        }
    }
    assert_eq!(
        timeout(Duration::from_secs(10), requeued.notified())
            .await
            .ok(),
        Some(())
    );
}
