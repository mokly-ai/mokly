//! Read credit facts for the starter's sessions that last ran on Mokly credits.

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::AgentPool;
use mkc_domain::ids::UserId;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sessions::AgentSession;
use mkc_store_interface::store::Queries;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::model_gateway::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

use super::service::ProjectMember;

/// Current Mokly credit facts for a session's starter.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub(super) enum AgentSessionCredits {
    /// The Team pool has at least one whole cent left.
    Pool {
        /// Included credits left, rounded down to whole cents.
        #[serde(rename = "leftCents")]
        #[schema(minimum = 1)]
        left_cents: i64,
        /// When the pool renews.
        #[serde(rename = "resetsAt")]
        resets_at: DateTime<Utc>,
        /// Whether a tenth or less of the included credits remain.
        low: bool,
    },
    /// The Team pool has less than one whole cent left.
    Overage {
        /// Overage spent this period, rounded up to whole cents.
        #[serde(rename = "spentCents")]
        #[schema(minimum = 0)]
        spent_cents: i64,
        /// The workspace's overage limit in cents.
        #[serde(rename = "limitCents")]
        #[schema(minimum = 0)]
        limit_cents: i64,
    },
    /// The starter's personal trial on Free.
    Trial {
        /// Trial credits left, rounded down to whole cents.
        #[serde(rename = "leftCents")]
        #[schema(minimum = 0)]
        left_cents: i64,
    },
}

impl AgentSessionCredits {
    fn team(pool: AgentPool) -> Result<Self> {
        let (Some(left_cents), Some(spent_cents), Some(limit_cents)) = (
            pool.credits_left_cents,
            pool.overage_spent_cents,
            pool.overage_limit_cents,
        ) else {
            return Err(ApiError::internal(IncompleteTeamPool));
        };
        Ok(if left_cents > 0 {
            Self::Pool {
                left_cents,
                resets_at: pool.resets_at,
                low: pool.credits_low,
            }
        } else {
            Self::Overage {
                spent_cents,
                limit_cents,
            }
        })
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_sessions/credits] Team pool is missing credit facts")]
struct IncompleteTeamPool;

impl ProjectMember<'_> {
    /// Read the pool once and give its facts only to eligible sessions in this response.
    pub(super) fn session_credits(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        sessions: &[AgentSession],
    ) -> Result<HashMap<Uuid, AgentSessionCredits>> {
        let own: Vec<_> = sessions
            .iter()
            .filter(|row| row.start.starter.id == reader)
            .map(|row| row.start.id)
            .collect();
        if own.is_empty() {
            return Ok(HashMap::new());
        }
        let eligible = queries
            .sessions_with_latest_turn_login(&own, MOKLY_CLAUDE_LOGIN_ID)
            .context("read sessions whose newest turn ran on Mokly credits")?;
        if eligible.is_empty() {
            return Ok(HashMap::new());
        }
        let pool = self
            .entitlements
            .read_agent_pool(queries, self.project().organization_id, self.runtime.now())
            .context("read session credit pool")?;
        let credits = match pool.plan {
            Plan::Team => AgentSessionCredits::team(pool)?,
            Plan::Free => AgentSessionCredits::Trial {
                left_cents: self
                    .entitlements
                    .trial_credit_left(queries, reader)
                    .context("read session starter's trial credits")?,
            },
        };
        Ok(eligible.into_iter().map(|id| (id, credits)).collect())
    }
}
