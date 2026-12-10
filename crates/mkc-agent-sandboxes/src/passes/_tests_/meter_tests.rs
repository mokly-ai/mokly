//! The meter settles the turns of exactly the records that it pauses.

#![allow(clippy::unwrap_used)]

use std::slice::from_ref;
use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_billing::agent_usage::{AgentCharge, AgentPool};
use mkc_billing::entitlements::EntitlementsMock;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sandbox_intervals::{AgentSandboxIntervalsMock, SandboxInterval};
use mkc_store_interface::agent_sandboxes::{
    AgentSandboxesMock, BranchSandboxState, UnpausedSandbox,
};
use mkc_store_interface::agent_usage::AgentUsageQueriesMock;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::turns::SandboxTurnsMock;

use super::charge;

const AT: DateTime<Utc> = DateTime::UNIX_EPOCH;
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(10));
const FIRST: Uuid = Uuid::from_u128(11);
const SECOND: Uuid = Uuid::from_u128(12);
const INTERVAL: Uuid = Uuid::from_u128(14);
const BRANCH: Uuid = Uuid::from_u128(41);

#[test]
fn the_meter_settles_turns_after_it_pauses_the_records() {
    let before = AT - TimeDelta::minutes(1);
    let records = [FIRST, SECOND].map(|id| UnpausedSandbox {
        id,
        project_id: Uuid::from_u128(20).into(),
        agent_branch_id: Uuid::from_u128(30 + id.as_u128()),
        state: BranchSandboxState::Running,
        busy: true,
        idle_since: before,
        session_id: Uuid::from_u128(50 + id.as_u128()),
    });
    let interval = SandboxInterval {
        id: INTERVAL,
        sandbox_id: records[0].id,
        workspace: WORKSPACE,
        agent_branch_id: records[0].agent_branch_id,
        started_at: before,
        ended_at: None,
        charged_until: before,
        timeout_end: AT + TimeDelta::minutes(1),
    };
    let paused_record = records[0].clone();
    let mut queries = Unimock::new((
        AgentUsageQueriesMock::lock_agent_billing
            .some_call(matching!(&WORKSPACE))
            .returns(Ok(None)),
        AgentSandboxesMock::lock_unpaused_agent_sandboxes
            .some_call(matching!((&WORKSPACE, when) if *when == AT))
            .returns(Ok(records.to_vec())),
        AgentSandboxIntervalsMock::lock_agent_sandbox_interval
            .some_call(matching!(&INTERVAL))
            .returns(Ok(Some(interval.clone()))),
        AgentSandboxIntervalsMock::move_agent_sandbox_interval_charge
            .some_call(matching!((&INTERVAL, when) if *when == AT))
            .returns(Ok(true)),
        AgentSandboxesMock::pause_agent_branch_sandbox
            .next_call(matching!((&FIRST, when, _) if *when == AT))
            .returns(Ok(true)),
        AgentSandboxesMock::pause_agent_branch_sandbox
            .next_call(matching!((&SECOND, when, _) if *when == AT))
            .returns(Ok(false)),
        SandboxTurnsMock::minutes_spent
            .next_call(matching!((_, _, when) if *when == AT))
            .answers_arc(Arc::new(move |_, _, paused, _| {
                assert_eq!(paused, from_ref(&paused_record));
                Ok(())
            })),
    ));
    let turns = queries.clone();
    let runtime = Unimock::new(
        RuntimeMock::id
            .each_call(matching!())
            .returns(Uuid::from_u128(71))
            .n_times(2),
    );
    let policy = Unimock::new(
        EntitlementsMock::charge_sandbox_time
            .some_call(matching!((_, _, &WORKSPACE, &BRANCH, start, end)
                if *start == AT - TimeDelta::minutes(1) && *end == AT))
            .returns(Ok(AgentCharge {
                split: Default::default(),
                pool: spent_pool(AT),
            })),
    );

    let paused = charge(&mut queries, &policy, &runtime, Some(&turns), &interval, AT).unwrap();

    assert_eq!(
        paused.iter().map(|record| record.id).collect::<Vec<_>>(),
        [FIRST]
    );
}

fn spent_pool(at: DateTime<Utc>) -> AgentPool {
    AgentPool {
        plan: Plan::Free,
        period_start: at - TimeDelta::days(1),
        resets_at: at + TimeDelta::days(29),
        seconds_included: 18_000,
        seconds_used: 18_000,
        minutes_included: 300,
        minutes_used: 300,
        credits_included_cents: None,
        credits_used_cents: None,
        credits_left_cents: None,
        overage_spent_cents: None,
        overage_limit_cents: None,
        overage_minute_millicents: None,
        minutes_spent: true,
        credits_low: false,
        credits_spent: false,
        team_credit_state: None,
    }
}
