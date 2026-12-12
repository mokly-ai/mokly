//! Shared clock, pool and service doubles for turn unit tests.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_billing::agent_usage::{AgentPool, TeamCreditState};
use mkc_billing::entitlements::Entitlements;
use mkc_domain::values::Plan;
use unimock::Unimock;

use crate::agent_runners::RunnerCommands;
use crate::model_gateway::issuer::TurnCredentialIssuer;

use super::service::DatabaseAgentTurns;

pub(crate) const AT: DateTime<Utc> = DateTime::UNIX_EPOCH;

pub(crate) fn pool(plan: Plan) -> AgentPool {
    AgentPool {
        plan,
        period_start: AT,
        resets_at: AT + TimeDelta::days(30),
        seconds_included: 18_000,
        seconds_used: 0,
        minutes_included: 300,
        minutes_used: 0,
        credits_included_cents: None,
        credits_used_cents: None,
        credits_left_cents: None,
        overage_spent_cents: None,
        overage_limit_cents: None,
        overage_minute_millicents: None,
        minutes_spent: false,
        credits_low: false,
        credits_spent: false,
        team_credit_state: (plan == Plan::Team).then_some(TeamCreditState::Pool),
    }
}

pub(super) fn service(
    issuer: Option<Arc<dyn TurnCredentialIssuer>>,
    entitlements: Option<Arc<dyn Entitlements>>,
    commands: Option<Arc<dyn RunnerCommands>>,
) -> DatabaseAgentTurns {
    DatabaseAgentTurns {
        issuer: issuer.unwrap_or_else(|| Arc::new(Unimock::new(()))),
        entitlements: entitlements.unwrap_or_else(|| Arc::new(Unimock::new(()))),
        commands: commands.unwrap_or_else(|| Arc::new(Unimock::new(()))),
    }
}
