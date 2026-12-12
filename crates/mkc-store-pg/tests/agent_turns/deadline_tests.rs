//! One scan selects only turns that reached the cap or whose tokens expired.

#![allow(clippy::expect_used)]

use mkc_store_interface::agent_turns::{
    AgentTurnLocation, NewAgentTurn, RunningAgentTurn, TurnStopCause,
};
use uuid::Uuid;

use super::{SANDBOX, SESSION, WORKSPACE, edit, seeded_store, time, turn};

#[test]
fn due_turns_include_both_boundaries_and_omit_ended_or_already_stopping_turns() {
    let (_schema, store) = seeded_store("agent_turn_deadlines").expect("requires Postgres");
    let [old, boundary, new, stopping, expired, ended] =
        [30, 31, 32, 33, 34, 35].map(Uuid::from_u128);
    edit(store.as_ref(), |queries| {
        for (id, start, expiry, stop_cause) in [
            (old, 0, 8000, None),
            (boundary, 1, 8000, None),
            (new, 2, 8000, None),
            (stopping, 1, 8000, Some(TurnStopCause::Credits)),
            (expired, 2, 7201, Some(TurnStopCause::Member)),
            (ended, 0, 7000, None),
        ] {
            queries.insert_agent_turn(&NewAgentTurn {
                started_at: time(start),
                expires_at: time(expiry),
                stop_cause,
                ..turn(id, &format!("deadline-{id}"))
            })?;
        }
        queries.end_agent_turn(ended, time(10))?;

        let due = queries.agent_turns_due(time(1), time(7201))?;
        assert_eq!(
            due.iter().map(|row| row.turn.id).collect::<Vec<_>>(),
            [old, boundary, expired]
        );
        let expected = AgentTurnLocation {
            workspace: WORKSPACE,
            branch: Uuid::from_u128(22),
            turn: RunningAgentTurn {
                id: expired,
                session_id: SESSION,
                sandbox_id: SANDBOX,
                stop_cause: Some(TurnStopCause::Member),
            },
            started_at: time(2),
            expires_at: time(7201),
        };
        assert_eq!(due[2], expected);
        assert_eq!(queries.unended_agent_turn(expired)?, Some(expected));
        assert_eq!(queries.unended_agent_turn(ended)?, None);
        Ok(())
    });
}

#[test]
fn record_turns_include_expired_tokens_and_exclude_ended_turns() {
    let (_schema, store) = seeded_store("agent_sandbox_turns").expect("requires Postgres");
    let [open, ended] = [70, 71].map(Uuid::from_u128);
    edit(store.as_ref(), |queries| {
        queries.insert_agent_turn(&turn(open, "open"))?;
        queries.insert_agent_turn(&turn(ended, "ended"))?;
        queries.end_agent_turn(ended, time(3))?;
        assert_eq!(queries.unended_agent_sandbox_turns(&[ended])?, []);
        assert_eq!(
            queries.unended_agent_sandbox_turns(&[SANDBOX])?,
            [RunningAgentTurn {
                id: open,
                session_id: SESSION,
                sandbox_id: SANDBOX,
                stop_cause: None,
            }]
        );
        Ok(())
    });
}
