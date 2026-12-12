//! Job claims, job writes fenced by the job ID, and the `sandbox` events of an ended record.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandboxes::{
    BranchSandboxSetup, BranchSandboxState, SandboxEndCause, SandboxJob, SandboxJobKind,
};
use mkc_store_interface::agent_sessions::{FirstSession, SessionEventKind};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{SECOND_SESSION, branch, database, new_sandbox, starter, time};

fn id(number: u128) -> Uuid {
    Uuid::from_u128(number)
}

/// A claimed record, the end of its claim and its attempts.
type Claimed = (Uuid, Option<DateTime<Utc>>, i32);

/// Claim at `now` until `until`, and give each claimed record.
fn claim(queries: &mut dyn Queries, now: i64, until: i64, limit: i64) -> Result<Vec<Claimed>> {
    Ok(queries
        .claim_agent_sandbox_jobs(time(now), time(until), limit)?
        .into_iter()
        .map(|sandbox| {
            let job = sandbox.job.unwrap();
            (sandbox.id, job.claimed_until, job.attempts)
        })
        .collect())
}

#[test]
fn a_claim_takes_due_jobs_oldest_claim_first_and_skips_locked_records() {
    let db = database();
    let claimed =
        |number: u128, until: i64, attempts: i32| (id(number), Some(time(until)), attempts);
    db.write(|queries| {
        for number in 1..=3 {
            let record = new_sandbox(number, branch(number), time(10));
            assert!(queries.insert_agent_branch_sandbox(&record)?);
        }
        assert_eq!(claim(queries, 20, 90, 1)?, [claimed(1001, 90, 1)]);
        assert_eq!(claim(queries, 21, 60, 1)?, [claimed(1002, 60, 1)]);
        assert_eq!(claim(queries, 22, 70, 5)?, [claimed(1003, 70, 1)]);
        assert_eq!(claim(queries, 59, 100, 5)?, []);
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(4, branch(4), time(50)))?);
        assert_eq!(claim(queries, 95, 150, 1)?, [claimed(1004, 150, 1)]);
        assert_eq!(
            claim(queries, 95, 150, 2)?,
            [claimed(1002, 150, 2), claimed(1003, 150, 2)]
        );
        assert!(queries.set_agent_sandbox_setup(id(1001), id(3001), BranchSandboxSetup::Done)?);
        assert!(queries.finish_agent_sandbox_job(id(1001), id(3001))?);
        assert_eq!(
            claim(queries, 200, 260, 5)?,
            [
                claimed(1002, 260, 3),
                claimed(1003, 260, 3),
                claimed(1004, 260, 2)
            ]
        );
        Ok(())
    });
    let mut blocker = db.connection();
    blocker
        .transaction::<_, diesel::result::Error, _>(|blocker| {
            agent_branch_sandboxes::table
                .find(id(1002))
                .select(agent_branch_sandboxes::id)
                .for_update()
                .first::<Uuid>(blocker)?;
            assert_eq!(
                db.write(|queries| claim(queries, 300, 360, 5)),
                [claimed(1003, 360, 4), claimed(1004, 360, 3)]
            );
            Ok(())
        })
        .unwrap();
}

#[test]
fn a_release_gives_back_the_claim_and_the_attempt_that_it_counted() {
    let db = database();
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(1, branch(1), time(10)))?);
        assert_eq!(claim(queries, 20, 80, 5)?, [(id(1001), Some(time(80)), 1)]);
        assert!(queries.release_agent_sandbox_job(id(1001), id(3001))?);
        assert_eq!(claim(queries, 21, 81, 5)?, [(id(1001), Some(time(81)), 1)]);
        assert!(queries.release_agent_sandbox_job(id(1001), id(3001))?);
        assert!(queries.release_agent_sandbox_job(id(1001), id(3001))?);
        assert_eq!(claim(queries, 22, 82, 5)?, [(id(1001), Some(time(82)), 1)]);
        Ok(())
    });
}

#[test]
fn job_writes_hold_only_while_the_job_is_the_records() {
    let db = database();
    let one = branch(1);
    let record = new_sandbox(1, one, time(10));
    let (job, other) = (id(3001), id(3999));
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&record)?);
        let installing = BranchSandboxSetup::Installing;
        assert!(!queries.extend_agent_sandbox_job(record.id, other, time(50))?);
        assert!(!queries.release_agent_sandbox_job(record.id, other)?);
        assert!(!queries.set_agent_sandbox_setup(record.id, other, installing)?);
        assert!(!queries.set_agent_sandbox_provider_ref(record.id, other, "sbx-1")?);
        assert!(!queries.finish_agent_sandbox_job(record.id, other)?);
        let current =
            |queries: &mut dyn Queries| queries.lock_agent_branch_sandbox(one.id).unwrap().unwrap();
        let unchanged = current(queries);
        assert_eq!(
            (unchanged.setup, unchanged.provider_ref, unchanged.job),
            (
                BranchSandboxSetup::Cloning,
                None,
                Some(SandboxJob {
                    kind: SandboxJobKind::Create,
                    id: job,
                    claimed_until: None,
                    attempts: 0,
                })
            )
        );

        assert!(queries.extend_agent_sandbox_job(record.id, job, time(50))?);
        let held = current(queries).job.and_then(|job| job.claimed_until);
        assert_eq!(held, Some(time(50)));
        assert!(queries.release_agent_sandbox_job(record.id, job)?);
        assert_eq!(current(queries).job.and_then(|job| job.claimed_until), None);
        assert!(queries.set_agent_sandbox_provider_ref(record.id, job, "sbx-1")?);
        assert!(queries.set_agent_sandbox_setup(record.id, job, installing)?);
        assert!(
            !queries.finish_agent_sandbox_job(record.id, job)?,
            "setup not done"
        );
        let installed = current(queries);
        assert_eq!(
            (
                installed.state,
                installed.setup,
                installed.provider_ref.as_deref()
            ),
            (BranchSandboxState::Starting, installing, Some("sbx-1"))
        );
        assert!(queries.set_agent_sandbox_setup(record.id, job, BranchSandboxSetup::Done)?);
        assert!(queries.finish_agent_sandbox_job(record.id, job)?);
        assert!(
            !queries.finish_agent_sandbox_job(record.id, job)?,
            "finished job"
        );
        let finished = current(queries);
        assert_eq!(
            (finished.state, finished.job),
            (BranchSandboxState::Running, None)
        );

        assert!(queries.pause_agent_branch_sandbox(record.id, time(60), id(3002))?);
        assert!(
            !queries.set_agent_sandbox_setup(record.id, job, installing)?,
            "replaced job"
        );
        assert!(queries.finish_agent_sandbox_job(record.id, id(3002))?);
        let paused = current(queries);
        assert_eq!(
            (paused.state, paused.setup, paused.job),
            (BranchSandboxState::Paused, BranchSandboxSetup::Done, None)
        );
        Ok(())
    });
}

#[test]
fn an_ended_sandbox_gives_each_session_of_its_branch_one_sandbox_event() {
    let db = database();
    let (one, two) = (branch(1), branch(2));
    let message = |number: u128, body: &str| SessionEventKind::Message {
        actor: starter(),
        message_id: id(number),
        body: body.into(),
        model: Default::default(),
        effort: Default::default(),
    };
    db.write(|queries| {
        queries.append_agent_session_event(one.session, time(1), &message(501, "First"))?;
        queries.append_agent_session_event(SECOND_SESSION, time(2), &message(502, "Second"))?;
        assert_eq!(
            queries.drop_waiting_agent_session_messages(SECOND_SESSION, time(3))?,
            1
        );
        let stop = SessionEventKind::Stop { actor: starter() };
        queries.append_agent_session_event(SECOND_SESSION, time(3), &stop)?;
        queries.append_agent_session_event(two.session, time(4), &message(503, "Other"))?;
        let record = new_sandbox(1, one, time(5));
        assert!(queries.insert_agent_branch_sandbox(&record)?);
        let lost = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(record.id, time(50), lost, id(3101))?);
        assert_eq!(
            queries.append_agent_sandbox_events(one.id, time(50), lost)?,
            2
        );

        let kinds = |queries: &mut dyn Queries, session: Uuid| {
            queries
                .agent_session_events(session, 0, 10)
                .unwrap()
                .into_iter()
                .map(|event| (event.sequence, event.created_at, event.kind))
                .collect::<Vec<_>>()
        };
        let sandbox = SessionEventKind::Sandbox { cause: lost };
        assert_eq!(
            kinds(queries, one.session),
            [
                (1, time(1), message(501, "First")),
                (2, time(50), sandbox.clone())
            ]
        );
        assert_eq!(
            kinds(queries, SECOND_SESSION),
            [
                (1, time(2), message(502, "Second")),
                (2, time(3), stop),
                (3, time(50), sandbox)
            ]
        );
        assert_eq!(
            kinds(queries, two.session),
            [(1, time(4), message(503, "Other"))]
        );
        assert_eq!(
            queries.waiting_agent_session_messages(one.session)?.len(),
            1
        );
        assert_eq!(queries.waiting_agent_session_messages(SECOND_SESSION)?, []);
        assert_eq!(
            queries.agent_session_first_message(one.session)?.as_deref(),
            Some("First")
        );
        assert_eq!(
            queries.first_agent_session(one.id)?,
            Some(FirstSession {
                title: None,
                message: Some("First".into())
            })
        );
        Ok(())
    });
}

#[test]
fn every_end_cause_reads_back_from_a_sandbox_event() {
    let db = database();
    let session = branch(2).session;
    let causes = [
        SandboxEndCause::Lost,
        SandboxEndCause::StartBranchMissing,
        SandboxEndCause::CloneFailed,
        SandboxEndCause::StartFailed,
        SandboxEndCause::NoRepository,
        SandboxEndCause::RepositoryNotSelected,
        SandboxEndCause::InstallationMissing,
        SandboxEndCause::InstallationSuspended,
        SandboxEndCause::InstallationDisconnected,
        SandboxEndCause::InstallationElsewhere,
    ];
    db.write(|queries| {
        for cause in causes {
            queries.append_agent_session_event(
                session,
                time(1),
                &SessionEventKind::Sandbox { cause },
            )?;
        }
        let read: Vec<_> = queries
            .agent_session_events(session, 0, 20)?
            .into_iter()
            .map(|event| event.kind)
            .collect();
        let expected: Vec<_> = causes
            .into_iter()
            .map(|cause| SessionEventKind::Sandbox { cause })
            .collect();
        assert_eq!(read, expected);
        Ok(())
    });
}
