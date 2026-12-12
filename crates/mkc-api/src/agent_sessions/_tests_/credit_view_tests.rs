//! The session credit view of a Team pool with billable overage room.

#![allow(clippy::unwrap_used)]

use mkc_billing::agent_usage::{AgentPool, TeamCreditState};
use mkc_domain::values::Plan;
use serde_json::{json, to_value};

use crate::agent_turns::fixtures::pool;

use super::AgentSessionCredits;

#[test]
fn an_overage_pool_maps_to_the_session_overage_facts() {
    let overage = AgentPool {
        team_credit_state: Some(TeamCreditState::Overage),
        credits_left_cents: Some(0),
        overage_spent_cents: Some(8),
        overage_limit_cents: Some(1700),
        ..pool(Plan::Team)
    };
    let credits = AgentSessionCredits::team(overage).unwrap();
    assert_eq!(
        to_value(credits).unwrap(),
        json!({"kind": "overage", "spentCents": 8, "limitCents": 1700})
    );
}
