//! Live lease writes and takeover of the same durable publish attempt.

use chrono::Duration;
use mkc_store_interface::build_log::BuildLogAppend;
use mkc_store_interface::build_state::{BuildState, BuildStep, BuildStream};
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::grant_tests::grant;
use super::log_tests::chunk;
use super::support::{attempt, finish, fixture, rc};

#[test]
fn prior_launch_intent_cannot_offer_a_new_attempt_for_takeover() {
    let Some(f) = fixture() else { return };
    let build = f.build("main", 1);
    f.schedule(&build);
    let first = attempt(f.now);
    let retry = attempt(f.now + Duration::minutes(2));
    f.store
        .transaction(&mut Callback(&mut |q| {
            for a in [&first, &retry] {
                q.start_build(build.id, a)?.unwrap();
                assert!(q.record_build_sandbox(build.id, a.lease_token, "sandbox", &|| a.now)?);
                assert!(q.set_build_step(build.id, a.lease_token, BuildStep::Publish, a.now)?);
                if a.operation_id == first.operation_id {
                    assert!(q.record_publish_launch_intent(build.id, a.lease_token, &|| a.now)?);
                    assert!(q.finish_build(
                        build.id,
                        Some(a.lease_token),
                        &finish(retry.now, BuildState::Queued)
                    )?);
                }
            }
            assert!(
                q.take_over_build(build.id, retry.lease_token, Uuid::now_v7(), &|| retry
                    .lease_expires_at)?
                    .is_none()
            );
            Ok(())
        }))
        .unwrap();
}

#[test]
fn sandbox_record_and_lease_release_require_the_running_live_token() {
    let Some(f) = fixture() else { return };
    let build = f.build("main", 1);
    f.schedule(&build);
    let a = attempt(f.now);
    let wrong = Uuid::now_v7();
    let handoff = f.now + Duration::seconds(30);
    f.store
        .transaction(&mut Callback(&mut |q| {
            let current = q.build_by_id(build.id)?.unwrap();
            assert_eq!(
                (
                    current.sandbox_provider_ref,
                    current.publish_stdout_offset,
                    current.publish_stderr_offset
                ),
                (None, None, None)
            );
            assert!(!q.record_build_sandbox(build.id, a.lease_token, "never-started", &|| f.now)?);
            q.start_build(build.id, &a)?.unwrap();
            assert!(!q.record_build_sandbox(build.id, wrong, "wrong-owner", &|| f.now)?);
            assert_eq!(q.build_by_id(build.id)?.unwrap().sandbox_provider_ref, None);
            assert!(q.record_build_sandbox(build.id, a.lease_token, "sandbox-1", &|| f.now)?);
            assert!(!q.release_build_lease(build.id, wrong, &|| handoff)?);
            assert_eq!(
                q.build_by_id(build.id)?.unwrap().lease_expires_at,
                Some(a.lease_expires_at)
            );
            assert!(q.release_build_lease(build.id, a.lease_token, &|| handoff)?);
            assert!(
                !q.record_build_sandbox(build.id, a.lease_token, "expired-owner", &|| handoff)?
            );
            assert!(!q.release_build_lease(build.id, a.lease_token, &|| handoff
                + Duration::seconds(1))?);
            assert!(!q.renew_build(build.id, a.lease_token, &|| handoff, Duration::minutes(2))?);
            let released = q.claim_build(&|| handoff)?.unwrap();
            assert_eq!(released.id, build.id);
            assert_eq!(released.state, BuildState::Running);
            assert_eq!(released.lease_expires_at, Some(handoff));
            assert_eq!(released.lease_token, Some(a.lease_token));
            assert_eq!(released.sandbox_provider_ref.as_deref(), Some("sandbox-1"));
            Ok(())
        }))
        .unwrap();
}

#[test]
fn a_takeover_keeps_the_attempt_grant_deadline_and_offsets_and_fences_the_old_owner() {
    let Some(f) = fixture() else { return };
    let build = f.build("main", 1);
    f.schedule(&build);
    let other_build = f.build("other", 2);
    f.schedule(&other_build);
    let a = attempt(f.now);
    let mut other_attempt = attempt(f.now);
    other_attempt.lease_expires_at += Duration::minutes(2);
    let g = grant(build.id, &a);
    let new_lease = Uuid::now_v7();
    let owned_at = a.deadline_at + Duration::seconds(1);
    let mut first = f.connection();
    let mut second = f.connection();
    f.store
        .transaction(&mut Callback(&mut |q| {
            q.start_build(build.id, &a)?.unwrap();
            q.start_build(other_build.id, &other_attempt)?.unwrap();
            assert!(q.mint_build_grant(&g)?);
            assert!(q.set_build_step(build.id, a.lease_token, BuildStep::Publish, f.now)?);
            assert!(!q.record_publish_launch_intent(build.id, a.lease_token, &|| f.now)?);
            assert!(
                q.take_over_build(build.id, a.lease_token, new_lease, &|| owned_at)?
                    .is_none()
            );
            assert!(q.record_build_sandbox(build.id, a.lease_token, "sandbox-1", &|| f.now)?);
            assert!(!q.record_publish_launch_intent(build.id, new_lease, &|| f.now)?);
            assert!(
                !q.record_publish_launch_intent(build.id, a.lease_token, &|| a.lease_expires_at)?
            );
            assert!(
                q.take_over_build(build.id, a.lease_token, new_lease, &|| owned_at)?
                    .is_none()
            );
            assert!(q.record_publish_launch_intent(build.id, a.lease_token, &|| f.now)?);
            assert!(
                q.take_over_build(build.id, a.lease_token, new_lease, &|| f.now)?
                    .is_none()
            );
            let mut output = chunk(a.operation_id, b"[redacted]".to_vec(), f.now);
            output.step = Some(BuildStep::Publish);
            assert_eq!(
                q.append_publish_log(build.id, &output, 0..68)?,
                BuildLogAppend::Appended
            );
            output.stream = BuildStream::Stderr;
            assert_eq!(
                q.append_publish_log(build.id, &output, 0..19)?,
                BuildLogAppend::Appended
            );
            Ok(())
        }))
        .unwrap();

    rc(&mut first, |q| {
        let claimed = q.claim_build(&|| a.lease_expires_at).unwrap().unwrap();
        assert_eq!(claimed.id, build.id);
        assert_eq!(claimed.sandbox_provider_ref.as_deref(), Some("sandbox-1"));
        assert_eq!(
            (claimed.publish_stdout_offset, claimed.publish_stderr_offset),
            (Some(68), Some(19))
        );
        rc(&mut second, |other| {
            assert!(other.claim_build(&|| owned_at).unwrap().is_none())
        });
        assert!(
            q.take_over_build(build.id, a.lease_token, a.lease_token, &|| owned_at)
                .unwrap()
                .is_none()
        );
        let resumed = q
            .take_over_build(build.id, a.lease_token, new_lease, &|| owned_at)
            .unwrap()
            .unwrap();
        assert_eq!(resumed.state, BuildState::Running);
        assert_eq!(resumed.step, Some(BuildStep::Publish));
        assert_eq!(resumed.attempt, 1);
        assert_eq!(resumed.attempt_operation_id, Some(a.operation_id));
        assert_eq!(resumed.started_at, Some(a.now));
        assert_eq!(resumed.deadline_at, Some(a.deadline_at));
        assert_eq!(resumed.lease_token, Some(new_lease));
        assert_eq!(
            resumed.lease_expires_at,
            Some(owned_at + Duration::minutes(2))
        );
        assert_eq!(resumed.sandbox_provider_ref, claimed.sandbox_provider_ref);
        assert_eq!(
            (resumed.publish_stdout_offset, resumed.publish_stderr_offset),
            (Some(68), Some(19))
        );
        assert_eq!(resumed.log_sequence, 2);
        assert_eq!(q.build_attempt_grant(build.id, 1).unwrap(), Some(g));
    });
    rc(&mut second, |q| {
        let later = owned_at + Duration::minutes(2);
        assert!(
            q.take_over_build(build.id, a.lease_token, Uuid::now_v7(), &|| later)
                .unwrap()
                .is_none()
        );
        assert!(
            !q.release_build_lease(build.id, a.lease_token, &|| owned_at)
                .unwrap()
        );
        assert!(
            !q.finish_build(
                build.id,
                Some(a.lease_token),
                &finish(owned_at, BuildState::Queued)
            )
            .unwrap()
        );
        assert_eq!(
            q.build_by_id(build.id).unwrap().unwrap().lease_token,
            Some(new_lease)
        );
    });
}

#[test]
fn an_expired_install_with_a_sandbox_is_still_a_recovery_candidate() {
    let Some(f) = fixture() else { return };
    let build = f.build("main", 1);
    f.schedule(&build);
    let a = attempt(f.now);
    f.store
        .transaction(&mut Callback(&mut |q| {
            q.start_build(build.id, &a)?.unwrap();
            assert!(q.record_build_sandbox(build.id, a.lease_token, "sandbox-1", &|| f.now)?);
            assert!(q.set_build_step(build.id, a.lease_token, BuildStep::Install, f.now)?);
            let at = a.lease_expires_at;
            assert_eq!(q.claim_build(&|| at)?.unwrap().id, build.id);
            assert!(
                q.take_over_build(build.id, a.lease_token, Uuid::now_v7(), &|| at)?
                    .is_none()
            );
            assert!(q.finish_build(
                build.id,
                Some(a.lease_token),
                &finish(at, BuildState::Queued)
            )?);
            assert_eq!(q.build_by_id(build.id)?.unwrap().state, BuildState::Queued);
            Ok(())
        }))
        .unwrap();
}
