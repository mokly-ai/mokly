//! Read credit facts for the starter's sessions that last ran on Mokly credits.

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::{AgentPool, TeamCreditState};
use mkc_domain::ids::UserId;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sessions::AgentSession;
use mkc_store_interface::store::Queries;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::model_gateway::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

use super::service::ProjectMember;

/// Current Mokly credit facts for a session's starter.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub(super) enum AgentSessionCredits {
    /// The Team pool has included credits left.
    Pool {
        /// Included credits left, rounded down to whole cents.
        #[serde(rename = "leftCents")]
        #[schema(minimum = 0)]
        left_cents: i64,
        /// When the pool renews.
        #[serde(rename = "resetsAt")]
        resets_at: DateTime<Utc>,
        /// Whether a tenth or less of the included credits remain.
        low: bool,
    },
    /// The included credits are used up and billable overage room remains.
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
    /// The included credits and billable overage room are used up.
    Spent {
        /// When the pool renews.
        #[serde(rename = "resetsAt")]
        resets_at: DateTime<Utc>,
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
        let (Some(state), Some(left_cents), Some(spent_cents), Some(limit_cents)) = (
            pool.team_credit_state,
            pool.credits_left_cents,
            pool.overage_spent_cents,
            pool.overage_limit_cents,
        ) else {
            return Err(ApiError::internal(IncompleteTeamPool));
        };
        Ok(match state {
            TeamCreditState::Pool => Self::Pool {
                left_cents,
                resets_at: pool.resets_at,
                low: pool.credits_low,
            },
            TeamCreditState::Overage => Self::Overage {
                spent_cents,
                limit_cents,
            },
            TeamCreditState::Spent => Self::Spent {
                resets_at: pool.resets_at,
                spent_cents,
                limit_cents,
            },
        })
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_sessions/credits] Team pool is missing credit facts")]
struct IncompleteTeamPool;

/// Whether this reader can see the session's current Mokly credit facts.
pub(super) fn shows_credits(session: &AgentSession, reader: UserId) -> bool {
    session.start.starter.id == reader
        && session.latest_turn_login_id.as_deref() == Some(MOKLY_CLAUDE_LOGIN_ID)
}

impl ProjectMember<'_> {
    /// Read the shared credit facts once when a session in this response can show them.
    pub(super) fn session_credits(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        sessions: &[AgentSession],
    ) -> Result<Option<AgentSessionCredits>> {
        if !sessions
            .iter()
            .any(|session| shows_credits(session, reader))
        {
            return Ok(None);
        }
        let pool = self
            .entitlements
            .read_agent_pool(queries, self.project().organization_id, self.runtime.now())
            .context("read session credit pool")?;
        Ok(Some(match pool.plan {
            Plan::Team => AgentSessionCredits::team(pool)?,
            Plan::Free => AgentSessionCredits::Trial {
                left_cents: self
                    .entitlements
                    .trial_credit_left(queries, reader)
                    .context("read session starter's trial credits")?,
            },
        }))
    }
}

#[cfg(test)]
#[path = "_tests_/credit_view_tests.rs"]
mod credit_view_tests;
