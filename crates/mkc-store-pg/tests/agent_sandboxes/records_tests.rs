//! Inserts, locks, pauses, resumes, ends and reader reports of sandbox records.

use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandbox_intervals::SandboxInterval;
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxSetup, BranchSandboxState, SandboxBinding, SandboxEnd,
    SandboxEndCause, SandboxJob, SandboxJobKind, SandboxResume,
};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{PROJECT, SECOND_SESSION, WORKSPACE, branch, database, new_sandbox, time};

fn id(number: u128) -> Uuid {
    Uuid::from_u128(number)
}

fn interval(queries: &mut dyn Queries, number: u128) -> SandboxInterval {
    queries
        .lock_agent_sandbox_interval(id(number))
        .unwrap()
        .unwrap()
}

fn job(kind: SandboxJobKind, number: u128) -> Option<SandboxJob> {
    Some(SandboxJob {
        kind,
        id: id(number),
        claimed_until: None,
        attempts: 0,
    })
}

#[test]
fn a_branch_holds_one_record_that_has_not_ended_with_its_first_interval() {
    let db = database();
    let one = branch(1);
    let first = new_sandbox(1, one, time(10));
    let mut second = new_sandbox(2, one, time(20));
    second.restart = true;
    let started = BranchSandbox {
        id: id(1001),
        project_id: PROJECT,
        agent_branch_id: one.id,
        state: BranchSandboxState::Starting,
        setup: BranchSandboxSetup::Cloning,
        restart: false,
        trigger_session_id: one.session,
        operation_id: id(2001),
        provider_ref: None,
        created_at: time(10),
        unpaused_at: Some(time(10)),
        reader_at: None,
        renewed_at: None,
        end: None,
        job: job(SandboxJobKind::Create, 3001),
    };
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&first)?);
        assert!(
            !queries.insert_agent_branch_sandbox(&second)?,
            "second current record"
        );
        Ok(())
    });
    let mut observer = db.connection();
    db.write(|queries| {
        assert_eq!(
            queries.lock_agent_branch_sandbox(one.id)?,
            Some(started.clone())
        );
        let unlocked = agent_branch_sandboxes::table
            .find(first.id)
            .select(agent_branch_sandboxes::id)
            .for_update()
            .skip_locked()
            .first::<Uuid>(&mut observer)
            .optional()
            .unwrap();
        assert_eq!(unlocked, None, "another connection can lock the record");
        assert_eq!(
            interval(queries, 4001),
            SandboxInterval {
                id: id(4001),
                sandbox_id: id(1001),
                workspace: WORKSPACE,
                agent_branch_id: one.id,
                started_at: time(10),
                ended_at: None,
                charged_until: time(10),
                timeout_end: time(910),
            }
        );
        assert_eq!(queries.lock_agent_sandbox_interval(id(4002))?, None);
        assert_eq!(queries.lock_agent_branch_sandbox(branch(2).id)?, None);
        assert_eq!(
            queries.agent_sandbox_binding(first.id)?,
            Some(SandboxBinding {
                project_id: PROJECT,
                branch: "starter/one".into(),
                ended: false,
            })
        );
        assert_eq!(queries.agent_sandbox_binding(id(9))?, None);

        let cause = SandboxEndCause::CloneFailed;
        assert!(queries.end_agent_branch_sandbox(first.id, time(30), cause, id(3101))?);
        assert!(!queries.end_agent_branch_sandbox(first.id, time(31), cause, id(3102))?);
        assert_eq!(queries.lock_agent_branch_sandbox(one.id)?, None);
        assert_eq!(
            queries
                .agent_sandbox_binding(first.id)?
                .map(|bound| bound.ended),
            Some(true)
        );
        assert_eq!(interval(queries, 4001).ended_at, Some(time(30)));
        assert!(
            queries.insert_agent_branch_sandbox(&second)?,
            "record after the end"
        );
        let current = queries.lock_agent_branch_sandbox(one.id)?.unwrap();
        assert_eq!((current.id, current.restart), (id(1002), true));
        Ok(())
    });
}

#[test]
fn pause_resume_and_end_move_the_state_the_job_and_the_intervals() {
    let db = database();
    let one = branch(1);
    let record = new_sandbox(1, one, time(10));
    let resume = |job: u128, interval: u128, at: i64| SandboxResume {
        id: record.id,
        trigger_session_id: SECOND_SESSION,
        job_id: id(job),
        interval_id: id(interval),
        at: time(at),
    };
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&record)?);
        assert!(queries.record_agent_sandbox_reader(one.id, time(20))?);
        assert!(queries.pause_agent_branch_sandbox(record.id, time(70), id(3101))?);
        let paused = queries.lock_agent_branch_sandbox(one.id)?.unwrap();
        assert_eq!(
            (
                paused.state,
                paused.unpaused_at,
                paused.reader_at,
                paused.job
            ),
            (
                BranchSandboxState::Paused,
                None,
                None,
                job(SandboxJobKind::Pause, 3101)
            )
        );
        assert_eq!(interval(queries, 4001).ended_at, Some(time(70)));
        assert!(!queries.pause_agent_branch_sandbox(record.id, time(71), id(3102))?);

        assert!(queries.resume_agent_branch_sandbox(&resume(3103, 4102, 100))?);
        assert!(!queries.resume_agent_branch_sandbox(&resume(3104, 4103, 101))?);
        let resumed = queries.lock_agent_branch_sandbox(one.id)?.unwrap();
        assert_eq!(
            (
                resumed.state,
                resumed.unpaused_at,
                resumed.trigger_session_id,
                resumed.job
            ),
            (
                BranchSandboxState::Starting,
                Some(time(100)),
                SECOND_SESSION,
                job(SandboxJobKind::Create, 3103)
            ),
            "a resume before the setup is done continues the create job"
        );
        let opened = interval(queries, 4102);
        assert_eq!(
            (opened.started_at, opened.ended_at, opened.charged_until),
            (time(100), None, time(100))
        );

        assert!(queries.set_agent_sandbox_setup(record.id, id(3103), BranchSandboxSetup::Done)?);
        assert!(queries.finish_agent_sandbox_job(record.id, id(3103))?);
        assert!(queries.pause_agent_branch_sandbox(record.id, time(150), id(3105))?);
        assert!(queries.resume_agent_branch_sandbox(&resume(3106, 4104, 160))?);
        let job_kind = queries
            .lock_agent_branch_sandbox(one.id)?
            .and_then(|sandbox| sandbox.job)
            .map(|job| job.kind);
        assert_eq!(job_kind, Some(SandboxJobKind::Resume));
        assert!(queries.pause_agent_branch_sandbox(record.id, time(155), id(3107))?);
        assert_eq!(
            interval(queries, 4104).ended_at,
            Some(time(160)),
            "an interval closes no earlier than its start"
        );

        let cause = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(record.id, time(200), cause, id(3108))?);
        let ended = queries
            .claim_agent_sandbox_jobs(time(200), time(260), 10)?
            .pop()
            .unwrap();
        assert_eq!(
            (ended.state, ended.unpaused_at, ended.end),
            (
                BranchSandboxState::Ended,
                None,
                Some(SandboxEnd {
                    at: time(200),
                    cause
                })
            )
        );
        assert_eq!(
            ended.job.map(|job| (job.kind, job.id)),
            Some((SandboxJobKind::Destroy, id(3108)))
        );
        assert!(!queries.pause_agent_branch_sandbox(record.id, time(201), id(3109))?);
        assert!(!queries.resume_agent_branch_sandbox(&resume(3110, 4105, 202))?);
        Ok(())
    });
}

#[test]
fn a_reader_report_marks_only_an_unpaused_record_and_never_moves_back() {
    let db = database();
    let one = branch(1);
    let record = new_sandbox(1, one, time(10));
    db.write(|queries| {
        assert!(
            !queries.record_agent_sandbox_reader(one.id, time(11))?,
            "no record"
        );
        assert!(queries.insert_agent_branch_sandbox(&record)?);
        let reader = |queries: &mut dyn Queries| {
            queries
                .lock_agent_branch_sandbox(one.id)
                .unwrap()
                .unwrap()
                .reader_at
        };
        for (at, expected) in [(20, 20), (15, 20), (25, 25)] {
            assert!(queries.record_agent_sandbox_reader(one.id, time(at))?);
            assert_eq!(reader(queries), Some(time(expected)), "report at {at}");
        }
        assert!(queries.pause_agent_branch_sandbox(record.id, time(30), id(3101))?);
        assert!(
            !queries.record_agent_sandbox_reader(one.id, time(31))?,
            "paused"
        );
        assert_eq!(reader(queries), None);
        Ok(())
    });
}
