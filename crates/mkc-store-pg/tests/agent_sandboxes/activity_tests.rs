//! The busy and idle facts of unpaused records, for the limit of two and the idle pass.

use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandbox_jobs::SandboxCandidate;
use mkc_store_interface::agent_sandboxes::{
    BranchSandboxSetup, BranchSandboxState, UnpausedSandbox,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{
    OTHER_PROJECT, OTHER_WORKSPACE, PROJECT, SECOND_SESSION, Seeded, WORKSPACE, branch, database,
    new_sandbox, starter, time,
};

fn id(number: u128) -> Uuid {
    Uuid::from_u128(number)
}

/// Insert record `number` of `seeded` at `start`, and make it run.
pub(super) fn running(
    queries: &mut dyn Queries,
    number: u128,
    seeded: Seeded,
    start: i64,
) -> Result<()> {
    let record = new_sandbox(number, seeded, time(start));
    assert!(queries.insert_agent_branch_sandbox(&record)?);
    assert!(queries.set_agent_sandbox_setup(record.id, record.job_id, BranchSandboxSetup::Done)?);
    assert!(queries.finish_agent_sandbox_job(record.id, record.job_id)?);
    Ok(())
}

pub(super) fn message(
    queries: &mut dyn Queries,
    session: Uuid,
    number: u128,
    at: i64,
) -> Result<()> {
    let kind = SessionEventKind::Message {
        actor: starter(),
        message_id: id(number),
        body: "Change the title".into(),
        model: Default::default(),
        effort: Default::default(),
    };
    queries.append_agent_session_event(session, time(at), &kind)?;
    Ok(())
}

/// A turn of `session` that started at `start` and whose token expires at `expires`.
pub(super) fn turn(
    queries: &mut dyn Queries,
    number: u128,
    session: Uuid,
    sandbox: Uuid,
    start: i64,
    expires: i64,
) -> Result<()> {
    queries.insert_agent_turn(&NewAgentTurn {
        id: id(number),
        session_id: session,
        sandbox_id: sandbox,
        model: Default::default(),
        effort: Default::default(),
        stop_cause: None,
        login_id: "login".into(),
        token_digest: format!("digest-{number}"),
        started_at: time(start),
        expires_at: time(expires),
        github_grant_id: None,
    })
}

#[test]
fn unpaused_records_report_busy_idle_and_session_facts() {
    let db = database();
    let (one, two, three, four, five, elsewhere) = (
        branch(1),
        branch(2),
        branch(3),
        branch(4),
        branch(5),
        branch(7),
    );
    db.write(|queries| {
        running(queries, 1, one, 10)?;
        message(queries, one.session, 501, 30)?;
        message(queries, SECOND_SESSION, 502, 45)?;
        turn(queries, 601, one.session, id(1001), 20, 7220)?;
        queries.end_agent_turn(id(601), time(40))?;
        turn(queries, 602, SECOND_SESSION, id(1001), 50, 7250)?;
        assert!(queries.record_agent_sandbox_reader(one.id, time(35))?);

        running(queries, 2, two, 12)?;
        message(queries, two.session, 503, 60)?;
        turn(queries, 603, two.session, id(1002), 1, 5)?;
        assert!(queries.record_agent_sandbox_reader(two.id, time(70))?);

        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(3, three, time(14)))?);

        running(queries, 4, four, 16)?;
        turn(queries, 604, four.session, id(1004), 17, 7217)?;
        queries.end_agent_turn(id(604), time(80))?;

        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(5, five, time(18)))?);
        assert!(queries.pause_agent_branch_sandbox(id(1005), time(19), id(3105))?);

        running(queries, 7, elsewhere, 20)
    });
    let unpaused =
        |number: u128, seeded: Seeded, runs: bool, busy: bool, idle: i64, session: Uuid| {
            UnpausedSandbox {
                id: id(1000 + number),
                project_id: PROJECT,
                agent_branch_id: seeded.id,
                state: if runs {
                    BranchSandboxState::Running
                } else {
                    BranchSandboxState::Starting
                },
                busy,
                idle_since: time(idle),
                session_id: session,
            }
        };
    let mut observer = db.connection();
    db.write(|queries| {
        assert_eq!(
            queries.lock_unpaused_agent_sandboxes(WORKSPACE, time(100))?,
            vec![
                unpaused(1, one, true, true, 45, SECOND_SESSION),
                unpaused(2, two, true, true, 70, two.session),
                unpaused(3, three, false, true, 14, three.session),
                unpaused(4, four, true, false, 80, four.session),
            ]
        );
        let unlocked = agent_branch_sandboxes::table
            .order(agent_branch_sandboxes::id)
            .select(agent_branch_sandboxes::id)
            .for_update()
            .skip_locked()
            .load::<Uuid>(&mut observer)
            .unwrap();
        assert_eq!(
            unlocked,
            [id(1005), id(1007)],
            "only the listed records are locked"
        );
        Ok(())
    });

    let candidate = |number: u128, seeded: Seeded| SandboxCandidate {
        id: id(1000 + number),
        workspace: if number == 7 {
            OTHER_WORKSPACE
        } else {
            WORKSPACE
        },
        project_id: if number == 7 { OTHER_PROJECT } else { PROJECT },
        agent_branch_id: seeded.id,
    };
    db.write(|queries| {
        assert_eq!(
            queries.idle_agent_sandboxes(time(100), time(75))?,
            vec![candidate(7, elsewhere)]
        );
        assert_eq!(
            queries.idle_agent_sandboxes(time(100), time(80))?,
            vec![candidate(7, elsewhere), candidate(4, four)]
        );
        Ok(())
    });
    db.write(|queries| {
        queries.end_agent_turn(id(602), time(102))?;
        queries.drop_waiting_agent_session_messages(one.session, time(103))?;
        let facts = queries.lock_unpaused_agent_sandboxes(WORKSPACE, time(104))?;
        assert_eq!(facts[0], unpaused(1, one, true, true, 102, SECOND_SESSION));
        Ok(())
    });
}
