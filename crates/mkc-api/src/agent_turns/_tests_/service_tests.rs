//! Choose whether a send steers, starts, or waits, and end a turn once.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::TimeDelta;
use mkc_store_interface::agent_session_events::{TurnEndCause, TurnEndEvent, TurnEndState};
use mkc_store_interface::agent_sessions::{AgentSessionsMock, SessionEvent, SessionEventKind};
use mkc_store_interface::agent_turns::{
    AgentTurnsMock, EndedAgentTurn, RunningAgentTurn, TurnStopCause,
};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::agent_runners::TurnRunnerCommand;
use crate::agent_runners::commands::RunnerCommandsMock;

use super::super::fixtures::{AT, service};
use super::{AgentTurnService, SendTarget};

const SESSION: Uuid = Uuid::from_u128(1);
const SANDBOX: Uuid = Uuid::from_u128(2);
const TURN: Uuid = Uuid::from_u128(3);
const RUNNING: RunningAgentTurn = RunningAgentTurn {
    id: TURN,
    session_id: SESSION,
    sandbox_id: SANDBOX,
    stop_cause: None,
};

#[test]
fn a_send_steers_only_a_running_turn_of_the_current_running_record() {
    let service = service(None, None, None);
    let mut queries = Unimock::new(
        AgentTurnsMock::running_agent_turn
            .some_call(matching!((&SESSION, at) if *at == AT))
            .returns(Ok(Some(RUNNING))),
    );
    assert_eq!(
        service
            .send_target(&mut queries, Some(SANDBOX), SESSION, AT)
            .unwrap(),
        SendTarget::Steer(RUNNING),
    );
    assert_eq!(
        service
            .send_target(&mut Unimock::new(()), None, SESSION, AT)
            .unwrap(),
        SendTarget::Wait,
    );

    let other = RunningAgentTurn {
        sandbox_id: Uuid::from_u128(4),
        ..RUNNING
    };
    let stopping = RunningAgentTurn {
        stop_cause: Some(TurnStopCause::Member),
        ..RUNNING
    };
    for (running, awaits, expected) in [
        (Some(other), true, SendTarget::Wait),
        (Some(stopping), true, SendTarget::Wait),
        (None, true, SendTarget::Wait),
        (None, false, SendTarget::Start(SANDBOX)),
    ] {
        let mut queries = Unimock::new((
            AgentTurnsMock::running_agent_turn
                .some_call(matching!((&SESSION, at) if *at == AT))
                .returns(Ok(running)),
            AgentTurnsMock::agent_session_turn_awaits_end
                .some_call(matching!(&SESSION))
                .returns(Ok(awaits)),
        ));
        assert_eq!(
            service
                .send_target(&mut queries, Some(SANDBOX), SESSION, AT)
                .unwrap(),
            expected
        );
    }
}

#[test]
fn stop_queues_one_command_and_keeps_the_first_cause() {
    let commands = Unimock::new(
        RunnerCommandsMock::queue
            .some_call(matching!((_, &SANDBOX, TurnRunnerCommand::Stop(control))
            if control.command_id.as_str() == "stop-00000000-0000-0000-0000-000000000003"))
            .returns(Ok(true)),
    );
    let service = service(None, None, Some(Arc::new(commands)));
    let mut queries = Unimock::new(
        AgentTurnsMock::set_agent_turn_stop_cause
            .some_call(matching!(&TURN, TurnStopCause::Member))
            .returns(Ok(true)),
    );
    assert!(
        service
            .stop(&mut queries, RUNNING, TurnStopCause::Member)
            .unwrap()
    );
    let stopping = RunningAgentTurn {
        stop_cause: Some(TurnStopCause::Member),
        ..RUNNING
    };
    assert!(
        !service
            .stop(&mut queries, stopping, TurnStopCause::Minutes)
            .unwrap()
    );
}

#[test]
fn api_turn_end_records_duration_and_cause_once() {
    let service = service(None, None, None);
    let end = AT + TimeDelta::milliseconds(1234);
    let expected = SessionEventKind::TurnEnd(TurnEndEvent {
        turn_id: "00000000-0000-0000-0000-000000000003".into(),
        thread: None,
        state: TurnEndState::Stopped,
        cause: Some(TurnEndCause::Sandbox),
        duration_ms: 1234,
        files: Vec::new(),
        omitted_file_count: 0,
        files_unavailable: true,
        error: None,
        end_reason: None,
    });
    let mut queries = Unimock::new((
        AgentTurnsMock::end_agent_turn
            .next_call(matching!(&TURN, _))
            .returns(Ok(Some(EndedAgentTurn {
                session_id: SESSION,
                started_at: AT,
                stop_cause: None,
            }))),
        AgentSessionsMock::append_agent_session_event
            .next_call(matching!(&SESSION, _, _))
            .answers_arc(Arc::new(move |_, _, at, event| {
                assert_eq!((at, event), (end, &expected));
                Ok(SessionEvent {
                    sequence: 2,
                    created_at: end,
                    kind: expected.clone(),
                })
            })),
        AgentTurnsMock::end_agent_turn
            .next_call(matching!(&TURN, _))
            .returns(Ok(None)),
    ));
    assert!(
        service
            .end(&mut queries, TURN, TurnEndCause::Sandbox, end)
            .unwrap()
    );
    assert!(
        !service
            .end(&mut queries, TURN, TurnEndCause::Sandbox, end)
            .unwrap()
    );
}
