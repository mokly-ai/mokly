//! Admission checks of starts and sends: the workspace plan, the project's
//! repository access and the sandbox minutes.

use std::result;

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::AgentPool;
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_publications::build_eligibility::repository_access;
use mkc_store_interface::store::Queries;

use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};
use crate::error_data::{AgentMinutesSpent, PlanRequired};

use super::service::ProjectMember;

/// Whether the effective project role can start a turn.
pub(crate) fn can_start(role: Role) -> bool {
    role >= Role::Member
}

/// Proof that the starter's effective role and the locked plan allow a turn.
pub(crate) struct TurnAdmission {
    _private: (),
}

/// Why the current role or plan prevents a turn from starting.
#[derive(Debug, thiserror::Error)]
pub(crate) enum TurnAdmissionRefusal {
    /// The starter lacks project access at member level or higher.
    #[error("[mkc-api/agent_sessions/admission] starter lacks member access")]
    PermissionDenied,
    /// The workspace plan does not allow private projects.
    #[error("[mkc-api/agent_sessions/admission] a private project requires Team")]
    PlanRequired,
}

impl TurnAdmission {
    /// Check the starter's effective project role and the plan read under the workspace lock.
    pub(crate) fn check(
        role: Option<Role>,
        plan: Plan,
        visibility: Visibility,
    ) -> result::Result<Self, TurnAdmissionRefusal> {
        if !role.is_some_and(can_start) {
            return Err(TurnAdmissionRefusal::PermissionDenied);
        }
        if !plan.allows_publication(visibility) {
            return Err(TurnAdmissionRefusal::PlanRequired);
        }
        Ok(Self { _private: () })
    }
}

impl From<TurnAdmissionRefusal> for ApiError {
    fn from(refusal: TurnAdmissionRefusal) -> Self {
        match refusal {
            TurnAdmissionRefusal::PermissionDenied => Self::PermissionDenied,
            TurnAdmissionRefusal::PlanRequired => Self::PlanRequired(PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".to_owned(),
            }),
        }
    }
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

    /// Check the route's role before reading the workspace plan.
    pub(super) fn admit_turn(&self, queries: &mut dyn Queries) -> Result<TurnAdmission> {
        let role = self.role();
        if !can_start(role) {
            return Err(ApiError::PermissionDenied);
        }
        let plan = self.lock_workspace(queries)?;
        Ok(TurnAdmission::check(
            Some(role),
            plan,
            self.project().visibility,
        )?)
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
