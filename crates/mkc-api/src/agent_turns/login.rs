//! Select the first usable login and apply the send-time credit check.

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::AgentPool;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, SessionAgent};
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::store::Queries;

use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};
use crate::error_data::AgentLoginRequired;

use super::service::DatabaseAgentTurns;

/// The member and workspace that supply a turn's login and pay for its usage.
#[derive(Clone, Copy)]
#[expect(
    unreachable_pub,
    reason = "Unimock exposes this type in its associated types."
)]
pub struct TurnPayer {
    pub(crate) workspace: OrganizationId,
    pub(crate) starter: UserId,
    pub(crate) agent: SessionAgent,
}

impl DatabaseAgentTurns {
    /// Pick a login in order. The dispatcher can start a turn on spent credits
    /// and let the gateway stop it at its first model request.
    pub(super) fn select(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
    ) -> Result<Option<TurnLogin>> {
        let login = queries
            .turn_login_candidates(payer.starter, payer.workspace, payer.agent)
            .context("read turn login candidates")?
            .select();
        if login == TurnLogin::MoklyCredits && !self.issuer.mokly_credits() {
            return Ok(None);
        }
        Ok(Some(login))
    }

    pub(super) fn admit(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
        pool: &AgentPool,
        at: DateTime<Utc>,
    ) -> Result<TurnLogin> {
        match self.select(queries, payer)? {
            Some(TurnLogin::MoklyCredits) => {
                if self
                    .entitlements
                    .mokly_credits_available(queries, payer.workspace, payer.starter, at)
                    .context("read the turn payer's Mokly credits")?
                {
                    return Ok(TurnLogin::MoklyCredits);
                }
                Err(login_required(pool, true))
            }
            Some(login) => Ok(login),
            None => Err(login_required(pool, false)),
        }
    }
}

fn login_required(pool: &AgentPool, credits_spent: bool) -> ApiError {
    ApiError::AgentSession(AgentSessionError::LoginRequired(AgentLoginRequired {
        plan: pool.plan,
        credits_spent,
        resets_at: (pool.plan == Plan::Team && credits_spent).then_some(pool.resets_at),
    }))
}

#[cfg(test)]
#[path = "_tests_/login_tests.rs"]
mod tests;
