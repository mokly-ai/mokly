//! Workspace plan and sandbox minute checks shared by starts and sends.

use chrono::{DateTime, Utc};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::store::Queries;

use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};
use crate::error_data::{AgentMinutesSpent, PlanRequired};

use super::service::ProjectMember;

pub(crate) fn can_start(role: Role) -> bool {
    role >= Role::Member
}

impl ProjectMember<'_> {
    pub(super) fn require_plan(&self, queries: &mut dyn Queries) -> Result<()> {
        let plan = queries
            .lock_agent_session_plan(self.project().organization_id)
            .context("read workspace session plan")?
            .ok_or(ApiError::NotFound)?;
        if !plan.allows_publication(self.project().visibility) {
            return Err(ApiError::PlanRequired(PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".to_owned(),
            }));
        }
        Ok(())
    }

    pub(super) fn require_sandbox_minutes(
        &self,
        queries: &mut dyn Queries,
        at: DateTime<Utc>,
    ) -> Result<()> {
        let pool = self
            .entitlements
            .read_agent_pool(queries, self.project().organization_id, at)
            .context("read agent minutes for admission")?;
        if let Some(spent) = AgentMinutesSpent::from_pool(pool) {
            return Err(ApiError::AgentSession(AgentSessionError::MinutesSpent(
                spent,
            )));
        }
        Ok(())
    }
}
