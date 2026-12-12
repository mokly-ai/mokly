//! Turn stops and ends through the API's passes over Postgres.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_store_interface::agent_sandboxes::{BranchSandboxState, SandboxEndCause, SandboxResume};
use mkc_store_interface::agent_session_events::TurnEndCause;
use mkc_store_interface::agent_session_messages::UnconsumedMessages;
use mkc_store_interface::agent_sessions::{SessionActor, SessionEventKind};
use mkc_store_interface::agent_turns::{NewAgentTurn, TurnStopCause};
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::error;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::api_transaction;

use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader};
use super::turn_stop_support::{
    TurnPasses, assert_end, assert_stop, assert_waiting, ended, queued_ids, seed_command,
    seed_commands, seed_steer, seed_turn, write,
};

#[tokio::test]
async fn a_two_hour_turn_gets_one_time_limit_stop_while_offline() {
    let fixture = Fixture::new().expect("turn stop tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    let at = now() + TimeDelta::hours(2);
    let turn = seed_turn(&fixture, &session, 10, at + TimeDelta::minutes(10), None);
    let pass = TurnPasses::new(&fixture, at);

    pass.time_limits(&fixture);
    pass.time_limits(&fixture);

    assert_eq!(ended(&fixture, turn.id), (Some("time-limit".into()), None));
    assert_stop(&fixture, &turn);
}

#[tokio::test]
async fn expired_turns_end_once_with_time_limit_or_their_first_stop_cause() {
    let fixture = Fixture::new().expect("turn stop tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    let second = fixture
        .add_session(Reader::Owner, &session, "Second session")
        .await;
    fixture.finish_sandbox_starts();
    let at = now() + TimeDelta::minutes(130);
    let turn = seed_turn(&fixture, &session, 10, at, None);
    let stopped = seed_turn(&fixture, &second, 11, at, Some(TurnStopCause::Credits));
    let first_start = format!("turn-{}", turn.id);
    let first_stop = format!("stop-{}", turn.id);
    seed_command(&fixture, &turn);
    let steer = seed_steer(&fixture, &stopped);
    let commands = [
        format!("turn-{}", stopped.id),
        format!("message-{steer}-{}", stopped.id),
        format!("stop-{}", stopped.id),
    ];
    seed_commands(&fixture, &stopped, &commands);
    let pass = TurnPasses::new(&fixture, at);

    pass.time_limits(&fixture);
    pass.time_limits(&fixture);

    assert_end(&fixture, &turn, at, 7_800_000, TurnEndCause::TimeLimit, &[]);
    assert_end(
        &fixture,
        &stopped,
        at,
        7_800_000,
        TurnEndCause::Credits,
        &[],
    );
    let all = [
        first_start.clone(),
        commands[0].clone(),
        commands[1].clone(),
        commands[2].clone(),
        first_stop.clone(),
    ];
    assert_dispatch_waits_for_runner_end(&fixture, &stopped, at, &all);
    assert_dispatch_waits_for_runner_end(&fixture, &turn, at, &[first_start, first_stop]);
    assert_eq!(
        ended(&fixture, turn.id),
        (Some("time-limit".into()), Some(at))
    );
}

#[tokio::test]
async fn spent_minutes_end_the_paused_records_turns_and_drop_waiting_messages() {
    let fixture = Fixture::new().expect("turn stop tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    let second = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    fixture.spend_free_minutes();
    let at = now() + TimeDelta::minutes(1);
    let turn = seed_turn(&fixture, &session, 10, at + TimeDelta::hours(1), None);
    let earlier = seed_turn(&fixture, &second, 11, at + TimeDelta::hours(1), None);
    let message = seed_steer(&fixture, &turn);
    let commands = [
        format!("turn-{}", turn.id),
        format!("message-{message}-{}", turn.id),
        format!("stop-{}", turn.id),
    ];
    seed_commands(&fixture, &turn, &commands[..2]);
    let steer = seed_steer(&fixture, &earlier);
    let pass = TurnPasses::new(&fixture, at);
    api_transaction::run(
        fixture.store.as_ref(),
        false,
        "stop a fixture turn",
        |queries| {
            queries.lock_agent_session_plan(WORKSPACE)?;
            queries.lock_agent_branch_sandbox(id(&second["agentBranchId"]))?;
            let running = queries.running_agent_turn(earlier.session_id, at)?.unwrap();
            assert!(pass.turns.stop(queries, running, TurnStopCause::Member)?);
            Ok(())
        },
    )
    .unwrap();

    pass.sandboxes(&fixture).run_once().await;

    for session in [&session, &second] {
        let record = fixture.sandbox(id(&session["agentBranchId"])).unwrap();
        assert_eq!(record.state, BranchSandboxState::Paused);
    }
    assert_end(&fixture, &turn, at, 60_000, TurnEndCause::Minutes, &[]);
    assert_end(&fixture, &earlier, at, 60_000, TurnEndCause::Member, &[]);
    assert_stop(&fixture, &earlier);
    assert_waiting(&fixture, turn.session_id, 0);
    assert_waiting(&fixture, earlier.session_id, 0);
    write(&fixture, |queries| {
        assert_eq!(
            queries.settle_agent_turn_messages(
                earlier.session_id,
                earlier.id,
                UnconsumedMessages::Refused(steer),
                at
            )?,
            0
        );
        Ok(())
    });
    write(&fixture, |queries| {
        queries.lock_agent_session_plan(WORKSPACE)?;
        assert!(queries.lock_agent_sandbox_record(turn.sandbox_id)?);
        let job = Uuid::from_u128(210);
        assert!(queries.resume_agent_branch_sandbox(&SandboxResume {
            id: turn.sandbox_id,
            trigger_session_id: turn.session_id,
            job_id: job,
            interval_id: Uuid::from_u128(211),
            at,
        })?);
        assert!(queries.finish_agent_sandbox_job(turn.sandbox_id, job)?);
        queries.append_agent_session_event(
            turn.session_id,
            at,
            &SessionEventKind::Message {
                actor: SessionActor {
                    id: Reader::Owner.id(),
                    name: Reader::Owner.name().to_owned(),
                },
                message_id: Uuid::from_u128(212),
                body: "Work after resume".to_owned(),
                model: turn.model,
                effort: turn.effort,
            },
        )?;
        Ok(())
    });
    assert_dispatch_waits_for_runner_end(&fixture, &turn, at, &commands);
}

fn assert_dispatch_waits_for_runner_end(
    fixture: &Fixture,
    turn: &NewAgentTurn,
    at: DateTime<Utc>,
    commands: &[String],
) {
    let ready = |queries: &mut dyn Queries| -> error::Result<bool> {
        Ok(queries
            .agent_dispatch_candidates(at)?
            .iter()
            .any(|candidate| candidate.session == turn.session_id))
    };
    write(fixture, |queries| {
        assert!(
            !ready(queries)?,
            "dispatch became eligible before the runner ended the turn"
        );
        assert!(queries.agent_session_turn_awaits_end(turn.session_id)?);
        Ok(())
    });
    assert_eq!(queued_ids(fixture, turn.sandbox_id), commands);

    write(fixture, |queries| {
        assert!(queries.lock_agent_sandbox_record(turn.sandbox_id)?);
        queries.delete_projected_runner_commands(turn.sandbox_id, &[turn.id.to_string()], &[])?;
        assert!(!queries.agent_session_turn_awaits_end(turn.session_id)?);
        assert!(
            ready(queries)?,
            "dispatch must become eligible after the runner ends the turn"
        );
        Ok(())
    });
}

#[tokio::test]
async fn a_lost_record_ends_its_turn_before_the_sandbox_event() {
    let fixture = Fixture::new().expect("turn stop tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    let second = fixture
        .add_session(Reader::Owner, &session, "Second session")
        .await;
    fixture.finish_sandbox_starts();
    let at = now() + TimeDelta::minutes(5);
    let turn = seed_turn(&fixture, &session, 10, at + TimeDelta::hours(1), None);
    let branch = id(&session["agentBranchId"]);
    write(&fixture, |queries| {
        let name = queries.agent_branch(PROJECT, branch)?.unwrap().name;
        queries.insert_connect_link(&ConnectLink {
            id: Uuid::from_u128(20),
            sandbox_id: turn.sandbox_id,
            project_id: PROJECT,
            branch: name.clone(),
            token_hash: "0".repeat(64),
            link_version: 1,
            mokly_version: "0.27.0".into(),
            platform: ConnectPlatform::Linux,
            machine_label: turn.sandbox_id.to_string(),
            checkout_id: "0123456789abcdef".into(),
            head_sha: "a".repeat(40),
            checkout_branch: Some(name),
            created_at: now(),
        })
    });
    seed_command(&fixture, &turn);
    let steer = seed_steer(&fixture, &turn);
    let pass = TurnPasses::new(&fixture, at);

    pass.sandboxes(&fixture).run_once().await;

    assert!(fixture.sandbox(branch).is_none());
    assert_end(
        &fixture,
        &turn,
        at,
        300_000,
        TurnEndCause::Sandbox,
        &[SessionEventKind::Sandbox {
            cause: SandboxEndCause::Lost,
        }],
    );
    assert!(queued_ids(&fixture, turn.sandbox_id).is_empty());
    assert_waiting(&fixture, turn.session_id, 0);
    assert_waiting(&fixture, id(&second["id"]), 0);
    write(&fixture, |queries| {
        assert_eq!(
            queries.settle_agent_turn_messages(
                turn.session_id,
                turn.id,
                UnconsumedMessages::Refused(steer),
                at
            )?,
            0
        );
        Ok(())
    });
}
