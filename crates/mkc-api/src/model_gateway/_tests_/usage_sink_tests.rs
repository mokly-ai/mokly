//! The usage sink's answer that it cannot charge, with a mocked store.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::DateTime;
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::agent_credit_holds::AgentCreditHoldsMock;
use mkc_store_interface::agent_turns::{AgentTurnPayer, AgentTurnsMock};
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::{StoreMock, Transaction};
use mokly_test_support::capture::Trace;
use runner_protocol::ids::TurnId;
use runner_protocol::turns::Agent;
use runner_sidecar::hooks::RequestId;
use runner_sidecar::usage::{ModelUsage, UsageSink, UsageSinkError};
use tokio::runtime::Builder;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::model_gateway::usage_sink::MoklyUsageSink;

use super::capture::{error_events, fields, logged};

const TURN: Uuid = Uuid::from_u128(2);
const ENTRY: Uuid = Uuid::from_u128(3);
const REQUEST: Uuid = Uuid::from_u128(4);

/// The read of the turn's payer in one case.
type PayerRead = fn() -> Result<Option<AgentTurnPayer>>;
/// The fields of each error event that one case logs, in order.
type Events = Vec<Vec<(String, String)>>;

/// A sink whose transaction finds no hold of the request, reads the turn's
/// payer with `read` and charges nothing.
fn sink(read: PayerRead) -> MoklyUsageSink {
    let queries = Unimock::new((
        AgentCreditHoldsMock::agent_credit_hold
            .some_call(matching!(&REQUEST))
            .returns(Ok(None)),
        AgentTurnsMock::agent_turn_payer
            .some_call(matching!(&TURN))
            .answers_arc(Arc::new(move |_, _| read())),
    ));
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    let clock = Unimock::new((
        RuntimeMock::id.some_call(matching!()).returns(ENTRY),
        RuntimeMock::now
            .some_call(matching!())
            .returns(DateTime::UNIX_EPOCH),
    ));
    MoklyUsageSink::new(Arc::new(store), Arc::new(clock), Arc::new(Unimock::new(())))
}

#[test]
fn an_answer_that_cannot_be_charged_fails_with_a_fixed_line_and_no_record_value() {
    let executor = Builder::new_current_thread().enable_all().build().unwrap();
    let cases: [(&str, PayerRead, Events); 2] = [
        (
            "unknown turn",
            || Ok(None),
            vec![fields(&[
                ("message", "agent usage not charged"),
                ("cause", r#""unknown turn""#),
            ])],
        ),
        (
            "failed read",
            || Err(Error::internal_message("test payer read failure")),
            vec![
                fields(&[
                    ("message", "store operation failed"),
                    ("operation", r#""charge agent usage""#),
                    ("error", "test payer read failure"),
                ]),
                fields(&[
                    ("message", "agent usage not charged"),
                    ("cause", r#""charge failed""#),
                ]),
            ],
        ),
    ];
    for (case, read, expected) in cases {
        let sink = sink(read);
        let usage = ModelUsage::new(
            TurnId::new(TURN.to_string()).unwrap(),
            "mokly-claude".into(),
            Agent::Claude,
            RequestId::from_u128(REQUEST.as_u128()),
        );
        let trace = Trace::default();

        let recorded = trace.in_scope(|| executor.block_on(sink.record(usage)));

        assert!(matches!(recorded, Err(UsageSinkError)), "{case}");
        assert_eq!(error_events(&trace), expected, "{case}");
        assert!(!logged(&trace, &TURN.to_string()), "{case}");
        assert!(!logged(&trace, "mokly-claude"), "{case}");
    }
}
