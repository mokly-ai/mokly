//! Admission checks of starts and sends: the workspace plan, the project's
//! repository access and the sandbox minutes.

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::AgentPool;
use mkc_domain::values::{Plan, Role};
use mkc_publications::build_eligibility::repository_access;
use mkc_store_interface::store::Queries;

use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};
use crate::error_data::{AgentMinutesSpent, PlanRequired};

use super::service::ProjectMember;

pub(crate) fn can_start(role: Role) -> bool {
    role >= Role::Member
}

impl ProjectMember<'_> {
    /// Lock the workspace row and read the workspace's plan. The workspace row is the first lock
    /// of the order that [`mkc_store_interface::agent_sandboxes`] gives.
    pub(super) fn lock_workspace(&self, queries: &mut dyn Queries) -> Result<Plan> {
        queries
            .lock_agent_session_plan(self.project().organization_id)
            .context("read workspace session plan")?
            .ok_or(ApiError::NotFound)
    }

    pub(super) fn require_plan(&self, queries: &mut dyn Queries) -> Result<()> {
        let plan = self.lock_workspace(queries)?;
        if !plan.allows_publication(self.project().visibility) {
            return Err(ApiError::PlanRequired(PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".to_owned(),
            }));
        }
        Ok(())
    }

    /// Refuse a start on a project that fails the shared repository access
    /// rule, with the answer of a start by a reader without GitHub.
    pub(super) fn require_repository(&self, queries: &mut dyn Queries) -> Result<()> {
        let access = repository_access(queries, self.project().id)
            .context("read project repository access")?;
        if access.is_none() {
            return Err(ApiError::PermissionDenied);
        }
        Ok(())
    }

    pub(super) fn require_sandbox_minutes(
        &self,
        queries: &mut dyn Queries,
        at: DateTime<Utc>,
    ) -> Result<AgentPool> {
        let pool = self
            .entitlements
            .read_agent_pool(queries, self.project().organization_id, at)
            .context("read agent minutes for admission")?;
        if let Some(spent) = AgentMinutesSpent::from_pool(pool) {
            return Err(ApiError::AgentSession(AgentSessionError::MinutesSpent(
                spent,
            )));
        }
        Ok(pool)
    }
}
