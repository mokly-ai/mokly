//! The Mokly credit ledger and holds of the gateway tests: answers, charges,
//! trial spend and held requests.

#![allow(clippy::unwrap_used)]

use diesel::prelude::*;
use mkc_db::schema::agent_credit_holds::agent_credit_holds;
use mkc_db::schema::agent_usage::agent_usage_entries;
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, Reader};

/// A Claude answer of 1 000 input and 500 output tokens.
pub(super) const ANSWER: &str = r#"{"id":"answer","model":"claude-sonnet-5-5","usage":{"input_tokens":1000,"output_tokens":500}}"#;
/// The list price of `ANSWER` in nanocents. Claude Sonnet 5.5 costs 2 US
/// dollars a million input tokens and 10 a million output tokens:
/// 1 000 × 200 000 + 500 × 1 000 000 = 700 000 000, which is 0.7 cents.
pub(super) const ANSWER_COST: i64 = 700_000_000;
/// The 5 US dollars of a new account's trial credit, in nanocents.
pub(super) const TRIAL_CREDIT: i64 = 500_000_000_000;

/// One entry of the usage ledger: its workspace, turn, login, payer, model,
/// input and output tokens, and cost.
pub(super) type Charge = (
    Uuid,
    Option<String>,
    Option<String>,
    Option<Uuid>,
    Option<String>,
    Option<i64>,
    Option<i64>,
    i64,
);

/// Each entry of the usage ledger.
pub(super) fn charges(fixture: &Fixture) -> Vec<Charge> {
    agent_usage_entries::table
        .select((
            agent_usage_entries::organization_id,
            agent_usage_entries::turn_id,
            agent_usage_entries::login_id,
            agent_usage_entries::payer_user_id,
            agent_usage_entries::model,
            agent_usage_entries::input_tokens,
            agent_usage_entries::output_tokens,
            agent_usage_entries::cost_nanocents,
        ))
        .load(&mut fixture.connection())
        .unwrap()
}

/// The trial credit that `reader` spent, in nanocents.
pub(super) fn trial_spent(fixture: &Fixture, reader: Reader) -> i64 {
    let mut spent = None;
    fixture
        .store
        .read(&mut Callback(&mut |queries| {
            spent = Some(queries.trial_credit_spent(reader.id())?);
            Ok(())
        }))
        .unwrap();
    spent.unwrap()
}

/// Spend `spent` nanocents of the trial credit of `reader`.
pub(super) fn spend_trial_credit(fixture: &Fixture, reader: Reader, spent: i64) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.lock_trial_credit(reader.id())?;
            queries.set_trial_credit_spent(reader.id(), spent)
        }))
        .unwrap();
}

/// The number of held requests.
pub(super) fn holds(fixture: &Fixture) -> i64 {
    agent_credit_holds::table
        .count()
        .get_result(&mut fixture.connection())
        .unwrap()
}
