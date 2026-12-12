//! Agent pool response, owner limit input, and transactional billing operations.

use chrono::{DateTime, Utc};
use mkc_billing::{agent_usage, error};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::store::Queries;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::api_transaction;
use crate::endpoints::object;
use crate::error::{ApiError, Result};

use super::read::billing_role;
use super::service::{DatabaseBillingService, Permission, authorize};

/// Included agent use and overage of the current pool period.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct AgentPool {
    plan: Plan,
    #[schema(format = DateTime)]
    period_start: DateTime<Utc>,
    #[schema(format = DateTime)]
    resets_at: DateTime<Utc>,
    #[schema(minimum = 0)]
    seconds_included: i64,
    #[schema(minimum = 0)]
    seconds_used: i64,
    #[schema(minimum = 0)]
    minutes_included: i64,
    #[schema(minimum = 0)]
    minutes_used: i64,
    #[schema(required, minimum = 0)]
    credits_included_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    credits_used_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    credits_left_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    overage_spent_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    overage_limit_cents: Option<i64>,
    /// Overage price per session minute in thousandths of a USD cent, null on Free.
    #[schema(required, minimum = 0)]
    overage_minute_millicents: Option<i64>,
    minutes_spent: bool,
    credits_low: bool,
    credits_spent: bool,
}

impl From<agent_usage::AgentPool> for AgentPool {
    fn from(pool: agent_usage::AgentPool) -> Self {
        Self {
            plan: pool.plan,
            period_start: pool.period_start,
            resets_at: pool.resets_at,
            seconds_included: pool.seconds_included,
            seconds_used: pool.seconds_used,
            minutes_included: pool.minutes_included,
            minutes_used: pool.minutes_used,
            credits_included_cents: pool.credits_included_cents,
            credits_used_cents: pool.credits_used_cents,
            credits_left_cents: pool.credits_left_cents,
            overage_spent_cents: pool.overage_spent_cents,
            overage_limit_cents: pool.overage_limit_cents,
            overage_minute_millicents: pool.overage_minute_millicents,
            minutes_spent: pool.minutes_spent,
            credits_low: pool.credits_low,
            credits_spent: pool.credits_spent,
        }
    }
}

/// The new limit in whole US dollars.
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SetAgentOverageLimit {
    #[schema(minimum = 0, maximum = 2_147_483_647)]
    pub(crate) limit_usd: i32,
}

impl SetAgentOverageLimit {
    pub(crate) fn decode(body: &[u8]) -> Result<Self> {
        let value: Self = object(body)?;
        if value.limit_usd < 0 {
            return Err(ApiError::ValidationFailed);
        }
        Ok(value)
    }
}

impl DatabaseBillingService {
    pub(super) fn read_agent_pool(
        &self,
        queries: &mut dyn Queries,
        workspace: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<AgentPool> {
        match self.entitlements.agent_pool(queries, workspace, now) {
            Ok(pool) => Ok(pool.into()),
            Err(error::Error::NotFound) => Err(ApiError::NotFound),
            Err(error::Error::Internal(source)) => Err(ApiError::Internal(source)),
            Err(error) => Err(ApiError::internal(error)),
        }
    }

    pub(super) fn save_agent_overage_limit(
        &self,
        actor: UserId,
        workspace: OrganizationId,
        limit_usd: i32,
    ) -> Result<AgentPool> {
        let now = self.runtime.now();
        api_transaction::run(
            self.store.as_ref(),
            false,
            "set agent overage limit",
            |queries| {
                authorize(billing_role(queries, actor, workspace)?, Permission::Manage)?;
                queries
                    .lock_agent_billing(workspace)?
                    .ok_or(ApiError::NotFound)?;
                queries.set_agent_overage_limit(workspace, limit_usd)?;
                self.read_agent_pool(queries, workspace, now)
            },
        )
    }
}
