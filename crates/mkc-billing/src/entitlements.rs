//! Organization-plan reads and derived project entitlements.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::agent_credit_holds::AgentCreditHold;
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_usage::{
    AgentCharge, AgentPool, CreditHold, CreditHoldRequest, ModelUsage, NANOCENTS_PER_CENT,
    PoolSnapshot, model_entry, trial_left,
};
use crate::error::{Error, ErrorResultExt, Feature, Result};
use crate::overage_price::{OverageVerification, VerifiedOveragePrice};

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
    /// Hold the largest cost of a model request on the Mokly credits of its
    /// payer, in the caller's serializable transaction.
    ///
    /// The hold is `Spent` when the payer's credits are spent, and `Busy`
    /// when the payer's other holds take each credit that is left.
    fn hold_mokly_credits(
        &self,
        queries: &mut dyn Queries,
        request: &CreditHoldRequest,
    ) -> Result<CreditHold>;
    /// Whether included sandbox time or billable overage room is available.
    fn sandbox_time_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<bool>;
    /// Charge an answer on Mokly credits in the caller's serializable transaction.
    ///
    /// A repeated `entry_id` charges nothing again and returns the first split.
    fn charge_model_usage(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        organization: OrganizationId,
        payer: UserId,
        usage: &ModelUsage,
        at: DateTime<Utc>,
    ) -> Result<AgentCharge>;
    /// Charge the answer of a held request to the credits and the period
    /// that its hold took, at the time of the request's start, in the
    /// caller's serializable transaction. The caller ends the hold in the
    /// same transaction, so that each held answer charges once.
    ///
    /// After a delete of the hold's workspace, a trial hold's answer still
    /// spends its payer's trial credit, with no ledger entry, and Mokly
    /// absorbs a pool hold's answer.
    fn charge_held_model_usage(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        hold: &AgentCreditHold,
        usage: &ModelUsage,
    ) -> Result<AgentChargeSplit>;
}

/// Database-backed entitlement policy with startup price verification.
pub struct DatabaseEntitlements {
    overage: Option<VerifiedOveragePrice>,
    shared_overage: Option<OverageVerification>,
}

impl DatabaseEntitlements {
    /// Construct entitlement policy from the startup verification outcome.
    pub const fn new(overage: Option<VerifiedOveragePrice>) -> Self {
        Self {
            overage,
            shared_overage: None,
        }
    }

    /// Construct entitlement policy backed by shared verification state.
    pub fn with_overage_verification(overage: OverageVerification) -> Self {
        Self {
            overage: None,
            shared_overage: Some(overage),
        }
    }

    /// The verified overage price of the shared state, else the startup one.
    pub(crate) fn current_overage(&self) -> Option<VerifiedOveragePrice> {
        self.shared_overage
            .as_ref()
            .and_then(OverageVerification::current)
            .or_else(|| self.overage.clone())
    }
}

impl Default for DatabaseEntitlements {
    fn default() -> Self {
        Self::with_overage_verification(OverageVerification::disabled())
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
        let overage = self.current_overage();
        Ok(PoolSnapshot::for_update(queries, organization, at, overage.as_ref())?.view())
    }

    fn read_agent_pool(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<AgentPool> {
        let overage = self.current_overage();
        Ok(PoolSnapshot::read(queries, organization, at, overage.as_ref())?.view())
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
        let overage = self.current_overage();
        let snapshot = PoolSnapshot::read(queries, organization, at, overage.as_ref())?;
        let left = snapshot.mokly_credits_left(|| {
            queries
                .trial_credit_spent(user)
                .context("read agent trial credit")
        })?;
        Ok(left > 0)
    }

    fn hold_mokly_credits(
        &self,
        queries: &mut dyn Queries,
        request: &CreditHoldRequest,
    ) -> Result<CreditHold> {
        self.hold(queries, request)
    }

    fn sandbox_time_available(
        &self,
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<bool> {
        Ok(
            PoolSnapshot::read(queries, organization, at, self.current_overage().as_ref())?
                .sandbox_available(),
        )
    }

    fn charge_model_usage(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        organization: OrganizationId,
        payer: UserId,
        usage: &ModelUsage,
        at: DateTime<Utc>,
    ) -> Result<AgentCharge> {
        self.charge(
            queries,
            model_entry(entry_id, organization, payer, usage, at),
        )
    }

    fn charge_held_model_usage(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        hold: &AgentCreditHold,
        usage: &ModelUsage,
    ) -> Result<AgentChargeSplit> {
        self.charge_held(queries, entry_id, hold, usage)
    }
}
