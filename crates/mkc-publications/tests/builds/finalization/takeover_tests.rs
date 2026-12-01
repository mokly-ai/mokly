//! A second worker resumes a released or expired publish attempt in Postgres.

use std::sync::{Arc, Mutex};

use chrono::TimeDelta;
use mkc_build_interface::error::Error;
use mkc_build_interface::log::{BuildLogChunk, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::runner::{BuildRunResult, BuildRunnerMock};
use mkc_domain::values::Visibility;
use mkc_publications::build_worker::service::{BuildClaim, BuildShutdown};
use mkc_store_interface::build_state::{self, BuildState};
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use super::super::upload_exchange::UploadExchange;
use super::support::{assert_finished, controlled_fixture, schedule, snapshot};

#[tokio::test(flavor = "multi_thread")]
async fn shutdown_releases_after_detach_and_the_next_worker_finishes_the_same_attempt() {
    let Some((fixture, clock)) = controlled_fixture() else {
        return;
    };
    let id = schedule(&fixture, 17);
    let polling = Arc::new(Notify::new());
    let detaching = Arc::new(Notify::new());
    let acknowledge = Arc::new(Notify::new());
    let finish_probes = Arc::new(Notify::new());
    let captured = Arc::new(Mutex::new(None));
    let first_runner = {
        let (polling, detaching, acknowledge, captured, finish_probes) = (
            polling.clone(),
            detaching.clone(),
            acknowledge.clone(),
            captured.clone(),
            finish_probes.clone(),
        );
        Unimock::new(
            BuildRunnerMock::run_detachable
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, request, sink, control| {
                    let (polling, detaching, acknowledge, captured, finish_probes) = (
                        polling.clone(),
                        detaching.clone(),
                        acknowledge.clone(),
                        captured.clone(),
                        finish_probes.clone(),
                    );
                    Box::pin(async move {
                        let operation = request.attempt_operation_id;
                        sink.sandbox_acquired(operation, "persistent-sandbox")
                            .await
                            .unwrap();
                        sink.step_started(operation, BuildStep::Publish)
                            .await
                            .unwrap();
                        polling.notify_one();
                        finish_probes.notified().await;
                        for line in [b"$ test -x cli\n".as_slice(), b"$ mokly publish\n"] {
                            sink.write(BuildLogChunk {
                                attempt_operation_id: operation,
                                step: BuildStep::Publish,
                                stream: BuildStream::System,
                                file_offsets: None,
                                bytes: line.to_vec(),
                            })
                            .await
                            .unwrap();
                        }
                        control.publish_launch_intended().await.unwrap();
                        for (stream, offset) in
                            [(BuildStream::Stdout, 36), (BuildStream::Stderr, 18)]
                        {
                            sink.write(BuildLogChunk {
                                attempt_operation_id: operation,
                                step: BuildStep::Publish,
                                stream,
                                file_offsets: Some(0..offset),
                                bytes: b"stored\n".to_vec(),
                            })
                            .await
                            .unwrap();
                        }
                        *captured.lock().unwrap() = Some(request);
                        control.detach_requested().await;
                        detaching.notify_one();
                        acknowledge.notified().await;
                        BuildRunResult::Detached
                    })
                })),
        )
    };
    let first = fixture.worker(Arc::new(first_runner), 1);
    let BuildClaim::Attempt(attempt) = first.claim().unwrap() else {
        panic!("must start")
    };
    let shutdown = BuildShutdown::default();
    let running = first.execute(*attempt, shutdown.clone());
    tokio::pin!(running);
    tokio::select! {
        result = &mut running => panic!("publish must be active before shutdown: {result:?}"),
        () = polling.notified() => {},
    }
    let (before, check) = snapshot(&fixture, id);
    assert_eq!(check.version, 3);
    assert_eq!(
        before.sandbox_provider_ref.as_deref(),
        Some("persistent-sandbox")
    );
    let mut grant = None;
    fixture.queries(&mut |queries| grant = queries.build_attempt_grant(id, 1).unwrap());
    let original_grant = grant.unwrap();
    let stop_at = fixture.runtime.now() + TimeDelta::seconds(10);
    *clock.lock().unwrap() = stop_at;
    shutdown.request();
    finish_probes.notify_one();
    tokio::select! {
        result = &mut running => panic!("lease must stay owned before detach acknowledgment: {result:?}"),
        () = detaching.notified() => {},
    }
    assert_eq!(
        snapshot(&fixture, id).0.lease_expires_at,
        before.lease_expires_at
    );
    acknowledge.notify_one();
    running.await.unwrap();
    let (released, check) = snapshot(&fixture, id);
    assert_eq!(released.lease_expires_at, Some(stop_at));
    assert_eq!(released.lease_token, before.lease_token);
    assert_eq!(released.state, BuildState::Running);
    assert_eq!(check.version, 3);

    UploadExchange::create(&fixture).commit(&captured.lock().unwrap().take().unwrap());
    fixture.queries(&mut |queries| {
        let mut project = fixture.project.clone();
        project.visibility = Visibility::Private;
        queries.save_project(&project).unwrap();
        let mut repository = fixture.repository.clone();
        repository.active = false;
        queries.save_github_repository(&repository).unwrap();
    });
    let read_cleanup_state = fixture.store.clone();
    let operation = released.attempt_operation_id.unwrap();
    let resumed_runner = Unimock::new((
        BuildRunnerMock::resume
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, request, _, _| {
                assert_eq!(request.build_id, id.0);
                assert_eq!(
                    request.attempt_operation_id,
                    before.attempt_operation_id.unwrap()
                );
                assert_eq!(request.deadline_at, before.deadline_at.unwrap());
                assert_eq!(request.sandbox_provider_ref, "persistent-sandbox");
                assert_eq!((request.stdout_offset, request.stderr_offset), (36, 18));
                Box::pin(async { BuildRunResult::Finished(BuildOutcome::Completed) })
            })),
        BuildRunnerMock::destroy_retained_sandbox
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, build, attempt, reference| {
                assert_eq!(
                    (build, attempt, reference.as_str()),
                    (id.0, operation, "persistent-sandbox")
                );
                let mut observed = None;
                read_cleanup_state
                    .read(&mut mkc_store_interface::store::Callback(&mut |q| {
                        observed = q.build_by_id(id)?;
                        Ok(())
                    }))
                    .unwrap();
                assert_eq!(observed.unwrap().state, BuildState::Published);
                Box::pin(async {})
            })),
    ));
    let second = fixture.configured_worker(Arc::new(resumed_runner), Arc::new(Unimock::new(())), 1);
    let BuildClaim::Attempt(attempt) = second.claim().unwrap() else {
        panic!("must take over")
    };
    let queued = schedule(&fixture, 19);
    assert!(matches!(second.claim().unwrap(), BuildClaim::Idle));
    assert_eq!(snapshot(&fixture, queued).0.state, BuildState::Queued);
    let (taken, check) = snapshot(&fixture, id);
    assert_ne!(taken.lease_token, released.lease_token);
    assert_eq!(
        taken.lease_expires_at,
        Some(stop_at + TimeDelta::minutes(2))
    );
    assert_eq!(taken.attempt, 1);
    assert_eq!(taken.started_at, released.started_at);
    assert_eq!(check.version, 3);
    second
        .execute(*attempt, BuildShutdown::default())
        .await
        .unwrap();
    let result = assert_finished(
        &fixture,
        id,
        BuildState::Published,
        None,
        None,
        Some(BuildStep::Publish),
        4,
    );
    assert_eq!(result.attempt, 1);
    assert_eq!(result.attempt_operation_id, released.attempt_operation_id);
    assert_eq!(result.log_sequence, 4);
    fixture.queries(&mut |queries| {
        let stored = queries.build_attempt_grant(id, 1).unwrap().unwrap();
        assert_eq!(stored.id, original_grant.id);
        assert_eq!(stored.token_digest, original_grant.token_digest);
        assert_eq!(stored.consumed_at, Some(stop_at));
        assert_eq!(queries.build_attempt_grant(id, 2).unwrap(), None);
    });
}

#[tokio::test(flavor = "multi_thread")]
async fn missing_supervisor_after_takeover_requeues_with_infrastructure_backoff() {
    let Some((fixture, clock)) = controlled_fixture() else {
        return;
    };
    let id = schedule(&fixture, 18);
    assert!(matches!(
        fixture.claim_worker(1).claim().unwrap(),
        BuildClaim::Attempt(_)
    ));
    let (started, _) = snapshot(&fixture, id);
    fixture.queries(&mut |queries| {
        let lease = started.lease_token.unwrap();
        let now = fixture.runtime.now();
        assert!(
            queries
                .record_build_sandbox(id, lease, "missing-sandbox", &|| now)
                .unwrap()
        );
        assert!(
            queries
                .set_build_step(id, lease, build_state::BuildStep::Publish, now)
                .unwrap()
        );
        assert!(
            queries
                .record_publish_launch_intent(id, lease, &|| now)
                .unwrap()
        );
    });
    let expiry = started.lease_expires_at.unwrap();
    *clock.lock().unwrap() = expiry;
    let runner = Unimock::new((
        BuildRunnerMock::resume
            .some_call(matching!(_, _, _))
            .answers(&|_, request, _, _| {
                assert_eq!(request.sandbox_provider_ref, "missing-sandbox");
                Box::pin(async {
                    BuildRunResult::Finished(BuildOutcome::Infrastructure(
                        Error::internal_message("publish supervisor heartbeat stopped")
                            .into_internal(),
                    ))
                })
            }),
        BuildRunnerMock::destroy_retained_sandbox
            .some_call(matching!(_, _, _))
            .answers(&|_, _, _, reference| {
                assert_eq!(reference, "missing-sandbox");
                Box::pin(async {})
            }),
    ));
    let worker = fixture.configured_worker(Arc::new(runner), Arc::new(Unimock::new(())), 1);
    let BuildClaim::Attempt(attempt) = worker.claim().unwrap() else {
        panic!("must take over")
    };
    worker
        .execute(*attempt, BuildShutdown::default())
        .await
        .unwrap();
    let result = assert_finished(
        &fixture,
        id,
        BuildState::Queued,
        None,
        None,
        Some(BuildStep::Publish),
        4,
    );
    assert_eq!(result.attempt, 1);
    assert_eq!(result.next_attempt_at, expiry + TimeDelta::seconds(60));
    assert_eq!(result.attempt_operation_id, started.attempt_operation_id);
}
