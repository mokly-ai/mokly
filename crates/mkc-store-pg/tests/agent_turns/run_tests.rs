//! Sandbox binding, live turns, and the queue's end fence.

#![allow(clippy::expect_used, clippy::unwrap_used)]

use diesel::prelude::*;
use mkc_db::schema::agent_turns::agent_turns;
use mkc_domain::values::{AgentEffort, AgentModel};
use mkc_store_interface::agent_runner_commands::NewRunnerCommand;
use mkc_store_interface::agent_turns::{
    EndedAgentTurn, NewAgentTurn, RunningAgentTurn, TurnStopCause,
};
use uuid::Uuid;

use super::{MISSING, RUNNING, SANDBOX, SESSION, edit, seeded_store, time, turn};

#[test]
fn turn_keeps_its_choice_and_first_stop_and_end() {
    let (schema, store) = seeded_store("agent_turn_run").expect("turn tests require Postgres");
    let starting = NewAgentTurn {
        model: AgentModel::Sonnet,
        effort: AgentEffort::Xhigh,
        ..turn(RUNNING, "digest")
    };
    edit(store.as_ref(), |queries| {
        queries.insert_agent_turn(&starting)
    });
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let row = agent_turns::table
        .find(RUNNING)
        .select((
            agent_turns::sandbox_id,
            agent_turns::model,
            agent_turns::effort,
        ))
        .first::<(Uuid, String, String)>(&mut connection)
        .unwrap();
    assert_eq!(row, (SANDBOX, "sonnet".to_owned(), "xhigh".to_owned()));
    let running = RunningAgentTurn {
        id: RUNNING,
        session_id: SESSION,
        sandbox_id: SANDBOX,
        stop_cause: None,
    };
    edit(store.as_ref(), |queries| {
        assert_eq!(queries.running_agent_turn(SESSION, time(1))?, Some(running));
        assert_eq!(
            queries.lock_running_agent_turn(RUNNING, time(1))?,
            Some(running)
        );
        assert_eq!(queries.running_agent_turn(SESSION, time(2))?, None);
        assert_eq!(queries.lock_running_agent_turn(RUNNING, time(2))?, None);
        assert!(queries.set_agent_turn_stop_cause(RUNNING, TurnStopCause::Member)?);
        assert!(!queries.set_agent_turn_stop_cause(RUNNING, TurnStopCause::Minutes)?);
        let stopping = RunningAgentTurn {
            stop_cause: Some(TurnStopCause::Member),
            ..running
        };
        assert_eq!(
            queries.running_agent_turn(SESSION, time(1))?,
            Some(stopping)
        );
        assert_eq!(
            queries.end_agent_turn(RUNNING, time(3))?,
            Some(EndedAgentTurn {
                session_id: SESSION,
                started_at: time(1),
                stop_cause: Some(TurnStopCause::Member),
            }),
        );
        assert_eq!(queries.end_agent_turn(RUNNING, time(4))?, None);
        assert_eq!(queries.running_agent_turn(SESSION, time(1))?, None);
        Ok(())
    });
}

#[test]
fn earlier_turn_waits_for_runner_while_its_command_remains() {
    let (_schema, store) =
        seeded_store("agent_turn_awaits_end").expect("turn tests require Postgres");
    edit(store.as_ref(), |queries| {
        queries.insert_agent_turn(&turn(RUNNING, "digest"))?;
        let mut command = NewRunnerCommand {
            sandbox_id: SANDBOX,
            command_id: "unrelated".to_owned(),
            turn_id: MISSING.to_string(),
            secret_key_id: "key".to_owned(),
            sealed: vec![18],
            created_at: time(0),
        };
        queries.queue_agent_runner_command(&command)?;
        assert!(!queries.agent_session_turn_awaits_end(SESSION)?);
        command.turn_id = RUNNING.to_string();
        command.command_id = format!("message-{MISSING}-{RUNNING}");
        queries.queue_agent_runner_command(&command)?;
        assert!(!queries.agent_session_turn_awaits_end(SESSION)?);
        command.command_id = format!("turn-{RUNNING}");
        queries.queue_agent_runner_command(&command)?;
        assert_eq!(queries.running_agent_turn(SESSION, time(2))?, None);
        assert!(queries.agent_session_turn_awaits_end(SESSION)?);
        let queued = queries.waiting_agent_runner_commands(SANDBOX)?;
        queries.delete_waiting_agent_runner_command(SANDBOX, queued[2].id)?;
        assert!(!queries.agent_session_turn_awaits_end(SESSION)?);
        Ok(())
    });
}
