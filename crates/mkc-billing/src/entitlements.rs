//! Organization-plan reads and derived project entitlements.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::store::Queries;

use crate::agent_usage::{AgentPool, NANOCENTS_PER_CENT, PoolSnapshot, trial_left};
use crate::error::{Error, ErrorResultExt, Feature, Result};
use crate::overage_price::VerifiedOveragePrice;

/// Plan behavior evaluated within the caller's transaction.
#[unimock::unimock(api = EntitlementsMock)]
pub trait Entitlements: Send + Sync {
    /// Read the organization's persisted plan.
    fn plan(&self, queries: &mut dyn Queries, organization: OrganizationId) -> Result<Plan>;
    /// Derive the default visibility for a newly created project.
    fn default_visibility(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
    ) -> Result<Visibility>;
    /// Require the plan that permits private projects.
    fn require_private_projects(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
    ) -> Result<()>;
    /// Observe the agent pool and save the current Stripe window when available.
    fn agent_pool(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<AgentPool>;
    /// Read the current agent pool without locking the workspace or saving a period.
    fn read_agent_pool(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<AgentPool>;
    /// Read the account's remaining Free trial credit, rounded down to cents.
    fn trial_credit_left(&self, queries: &mut dyn Queries, user: UserId) -> Result<i64>;
    /// Whether the account can make a model request on Mokly credits.
    fn mokly_credits_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        user: UserId,
        at: DateTime<Utc>,
    ) -> Result<bool>;
    /// Whether included sandbox time or billable overage room is available.
    fn sandbox_time_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<bool>;
}

/// Database-backed entitlement policy with startup price verification.
#[derive(Default)]
pub struct DatabaseEntitlements {
    pub(crate) overage: Option<VerifiedOveragePrice>,
}

impl DatabaseEntitlements {
    /// Construct entitlement policy from the startup verification outcome.
    pub const fn new(overage: Option<VerifiedOveragePrice>) -> Self {
        Self { overage }
    }
}

impl Entitlements for DatabaseEntitlements {
    fn plan(&self, queries: &mut dyn Queries, organization: OrganizationId) -> Result<Plan> {
        Ok(queries
            .organization(organization)
            .context("read organization plan")?
            .ok_or(Error::NotFound)?
            .plan)
    }

    fn default_visibility(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
    ) -> Result<Visibility> {
        Ok(
            if self.plan(queries, organization)?.allows_private_projects() {
                Visibility::Private
            } else {
                Visibility::Public
            },
        )
    }

    fn require_private_projects(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
    ) -> Result<()> {
        if self.plan(queries, organization)?.allows_private_projects() {
            Ok(())
        } else {
            Err(Error::PlanRequired {
                required: Plan::Team,
                feature: Feature::PrivateProjects,
            })
        }
    }

    fn agent_pool(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<AgentPool> {
        Ok(PoolSnapshot::for_update(queries, organization, at, self.overage.as_ref())?.view())
    }

    fn read_agent_pool(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<AgentPool> {
        Ok(PoolSnapshot::read(queries, organization, at, self.overage.as_ref())?.view())
    }

    fn trial_credit_left(&self, queries: &mut dyn Queries, user: UserId) -> Result<i64> {
        let spent = queries
            .trial_credit_spent(user)
            .context("read agent trial credit")?;
        Ok(trial_left(spent) / NANOCENTS_PER_CENT)
    }

    fn mokly_credits_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        user: UserId,
        at: DateTime<Utc>,
    ) -> Result<bool> {
        let snapshot = PoolSnapshot::read(queries, organization, at, self.overage.as_ref())?;
        Ok(match snapshot.plan {
            Plan::Free => {
                trial_left(
                    queries
                        .trial_credit_spent(user)
                        .context("read agent trial credit")?,
                ) > 0
            }
            Plan::Team => snapshot.credits_available(),
        })
    }

    fn sandbox_time_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<bool> {
        Ok(
            PoolSnapshot::read(queries, organization, at, self.overage.as_ref())?
                .sandbox_available(),
        )
    }
}
