//! Clean stops restore the attempt count and keep the ownership fences.

use chrono::{DateTime, Duration, Utc};
use mkc_store_interface::build_log::{BuildLogAppend, NewBuildLogChunk};
use mkc_store_interface::build_state::{BuildState, BuildStep};
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::grant_tests::grant;
use super::log_tests::chunk;
use super::support::{attempt, finish, fixture};

#[test]
fn stopping_before_launch_requeues_and_frees_a_slot_without_counting_the_attempt() {
    let Some(f) = fixture() else { return };
    let stopped = f.build("stopped", 1);
    let other = f.build("other", 2);
    let waiting = f.build("waiting", 3);
    for build in [&stopped, &other, &waiting] {
        f.schedule(build);
    }
    let first = attempt(f.now);
    let next = f.now + Duration::seconds(30);
    let dropped = attempt(next);
    let third = attempt(next);
    let first_grant = grant(stopped.id, &first);
    let mut dropped_grant = grant(stopped.id, &dropped);
    dropped_grant.attempt = 2;
    dropped_grant.token_digest = [8; 32];
    let stopped_at = next + Duration::seconds(1);
    let restart = attempt(stopped_at);
    let mut restart_grant = grant(stopped.id, &restart);
    restart_grant.attempt = 2;
    restart_grant.token_digest = [9; 32];
    f.store
        .transaction(&mut Callback(&mut |q| {
            q.start_build(stopped.id, &first)?.unwrap();
            assert!(q.mint_build_grant(&first_grant)?);
            assert!(q.finish_build(
                stopped.id,
                Some(first.lease_token),
                &finish(next, BuildState::Queued),
            )?);
            assert_eq!(q.start_build(stopped.id, &dropped)?.unwrap().attempt, 2);
            assert!(q.mint_build_grant(&dropped_grant)?);
            assert!(q.record_build_sandbox(stopped.id, dropped.lease_token, "stopped", &|| next)?);
            assert!(q.set_build_step(stopped.id, dropped.lease_token, BuildStep::Publish, next)?);
            q.append_build_log(
                stopped.id,
                &chunk(dropped.operation_id, b"stopped output".to_vec(), next),
            )?;
            q.start_build(other.id, &attempt(next))?.unwrap();
            assert!(q.start_build(waiting.id, &third)?.is_none());
            Ok(())
        }))
        .unwrap();
    f.store
        .transaction(&mut Callback(&mut |q| {
            assert!(q.requeue_stopped_build(stopped.id, dropped.lease_token, &|| stopped_at)?);
            Ok(())
        }))
        .unwrap();

    f.store
        .transaction(&mut Callback(&mut |q| {
            let queued = q.build_by_id(stopped.id)?.unwrap();
            assert_eq!(
                (queued.state, queued.attempt, queued.next_attempt_at),
                (BuildState::Queued, 1, stopped_at),
            );
            assert_eq!((queued.lease_token, queued.lease_expires_at), (None, None));
            assert_eq!((queued.step, queued.attempt_operation_id), (None, None));
            assert_eq!(
                (queued.deadline_at, queued.started_at, queued.finished_at),
                (None, None, None)
            );
            assert_eq!(queued.sandbox_provider_ref, None);
            assert_eq!(
                (queued.publish_stdout_offset, queued.publish_stderr_offset),
                (None, None)
            );
            assert_eq!(
                (
                    queued.log_bytes,
                    queued.log_head_sequence,
                    queued.log_elided_bytes
                ),
                (0, 0, 0)
            );
            assert!(!queued.log_complete);
            assert_eq!(queued.log_sequence, 1);
            assert!(q.build_attempt_grant(stopped.id, 2)?.is_none());
            assert_eq!(
                q.build_attempt_grant(stopped.id, 1)?,
                Some(first_grant.clone())
            );
            assert_eq!(
                q.append_publish_log(
                    stopped.id,
                    &publish_chunk(dropped.operation_id, stopped_at),
                    0..4
                )?,
                BuildLogAppend::AttemptMismatch,
            );
            assert!(
                q.build_log(f.project.id, stopped.id, 0, 10)?
                    .unwrap()
                    .chunks
                    .is_empty()
            );
            let check = q
                .pending_build_checks(stopped_at, 100, None)?
                .into_iter()
                .find(|check| check.build_id == stopped.id)
                .unwrap();
            assert_eq!((check.version, check.next_attempt_at), (6, stopped_at));
            assert_eq!(
                q.start_build(waiting.id, &third)?.unwrap().state,
                BuildState::Running
            );
            q.cancel_build(f.project.id, other.id, stopped_at)?.unwrap();
            let restarted = q.start_build(stopped.id, &restart)?.unwrap();
            assert_eq!((restarted.attempt, restarted.log_sequence), (2, 1));
            assert!(q.mint_build_grant(&restart_grant)?);
            assert!(!q.requeue_stopped_build(stopped.id, dropped.lease_token, &|| stopped_at)?);
            Ok(())
        }))
        .unwrap();
}

#[test]
fn only_a_live_owner_without_launch_intent_can_requeue() {
    let Some(f) = fixture() else { return };
    let build = f.build("main", 1);
    f.schedule(&build);
    let current = attempt(f.now);
    let upload = grant(build.id, &current);
    let stale = Uuid::now_v7();
    f.store
        .transaction(&mut Callback(&mut |q| {
            q.start_build(build.id, &current)?.unwrap();
            assert!(q.mint_build_grant(&upload)?);
            assert!(q.record_build_sandbox(build.id, current.lease_token, "sandbox", &|| f.now)?);
            assert!(q.set_build_step(build.id, current.lease_token, BuildStep::Publish, f.now)?);
            assert!(!q.requeue_stopped_build(build.id, stale, &|| f.now)?);
            assert!(
                !q.requeue_stopped_build(build.id, current.lease_token, &|| current
                    .lease_expires_at)?
            );
            assert!(q.record_publish_launch_intent(build.id, current.lease_token, &|| f.now)?);
            assert!(!q.requeue_stopped_build(build.id, current.lease_token, &|| f.now)?);
            let running = q.build_by_id(build.id)?.unwrap();
            assert_eq!(
                (running.state, running.attempt, running.lease_token),
                (BuildState::Running, 1, Some(current.lease_token)),
            );
            assert_eq!(q.build_attempt_grant(build.id, 1)?, Some(upload.clone()));
            assert_eq!(q.pending_build_checks(f.now, 10, None)?[0].version, 3);
            Ok(())
        }))
        .unwrap();
}

fn publish_chunk(operation: Uuid, at: DateTime<Utc>) -> NewBuildLogChunk {
    let mut chunk = chunk(operation, b"late".to_vec(), at);
    chunk.step = Some(BuildStep::Publish);
    chunk
}
