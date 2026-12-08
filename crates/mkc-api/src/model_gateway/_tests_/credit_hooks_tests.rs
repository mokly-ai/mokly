//! The request hooks' answers to a failed store and to the end of a request
//! with no hold, with a mocked store.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use axum::body::Bytes;
use axum::http::StatusCode;
use chrono::DateTime;
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::agent_turns::AgentTurnsMock;
use mkc_store_interface::error::Error;
use mkc_store_interface::store::{StoreMock, Transaction};
use mokly_test_support::capture::Trace;
use runner_protocol::ids::TurnId;
use runner_protocol::turns::Agent;
use runner_protocol::wire::Timestamp;
use runner_sidecar::hooks::{
    RequestEnd, RequestHooks, RequestId, RequestRefusal, RequestStart, Route,
};
use runner_sidecar::token::Claims;
use tokio::runtime::Builder;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::model_gateway::credit_hooks::MoklyCreditHooks;

use super::capture::{error_events, fields};
use super::support::MODEL_BODY;

const TURN: Uuid = Uuid::from_u128(2);
const REQUEST: RequestId = RequestId::from_u128(4);

/// The claims of a turn on Mokly credits.
fn claims() -> Claims {
    Claims {
        kid: "first".into(),
        agent: Agent::Claude,
        login_id: "mokly-claude".into(),
        turn_id: TurnId::new(TURN.to_string()).unwrap(),
        exp: Timestamp::from_millis(1_800_000_000_000).unwrap(),
        github_login_id: None,
    }
}

/// Hooks over `store` and `clock`, whose policy is never called.
fn hooks(store: Unimock, clock: Unimock) -> MoklyCreditHooks {
    MoklyCreditHooks::new(Arc::new(store), Arc::new(clock), Arc::new(Unimock::new(())))
}

#[test]
fn a_store_failure_answers_that_the_request_cannot_be_checked() {
    let executor = Builder::new_current_thread().enable_all().build().unwrap();
    let queries = Unimock::new(
        AgentTurnsMock::agent_turn_payer
            .some_call(matching!(&TURN))
            .answers_arc(Arc::new(|_, _| {
                Err(Error::internal_message("test payer read failure"))
            })),
    );
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    let clock = Unimock::new(
        RuntimeMock::now
            .some_call(matching!())
            .returns(DateTime::UNIX_EPOCH),
    );
    let hooks = hooks(store, clock);
    let request = RequestStart::new(
        REQUEST,
        claims(),
        Route::ClaudeMessages,
        Bytes::from_static(MODEL_BODY.as_bytes()),
    );
    let trace = Trace::default();

    let started = trace.in_scope(|| executor.block_on(hooks.start(request)));

    assert_eq!(started, Err(RequestRefusal::Unavailable));
    assert_eq!(
        error_events(&trace),
        [fields(&[
            ("message", "store operation failed"),
            ("operation", r#""hold Mokly credits of a request""#),
            ("error", "test payer read failure"),
        ])]
    );
}

#[test]
fn the_end_of_a_request_with_no_hold_reads_no_store() {
    let executor = Builder::new_current_thread().enable_all().build().unwrap();
    let hooks = hooks(Unimock::new(()), Unimock::new(()));

    executor.block_on(hooks.end(RequestEnd::new(
        REQUEST,
        Some(StatusCode::INTERNAL_SERVER_ERROR),
        false,
    )));
}
