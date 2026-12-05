//! Persistence contracts for agent usage, pool periods, and overage reports.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use uuid::Uuid;

use crate::error::Result;

/// Workspace facts used to read or charge an agent pool.
#[derive(Clone, Copy, Debug)]
pub struct AgentBillingSettings {
    /// The plan stored on the workspace.
    pub plan: Plan,
    /// The owner's limit in whole US dollars.
    pub overage_limit_usd: i32,
    /// A workspace closing for deletion cannot incur new overage.
    pub overage_stopped: bool,
}

/// Included use and queued overage for one workspace period.
#[derive(Clone, Copy, Debug)]
pub struct AgentPoolPeriod {
    /// Inclusive beginning of the period.
    pub start: DateTime<Utc>,
    /// Exclusive end of the period.
    pub end: DateTime<Utc>,
    /// Whether the window comes from a Stripe subscription.
    pub stripe_period: bool,
    /// Included sandbox seconds when the period row was last saved.
    pub included_seconds: i64,
    /// Included model credits in nanocents when the period row was last saved.
    pub included_nanocents: i64,
    /// Whole cents already placed in the overage outbox.
    pub reported_cents: i64,
}

/// Sums over the ledger entries whose occurrence time is in a period.
#[derive(Clone, Copy, Debug)]
pub struct AgentUsageTotals {
    /// All sandbox seconds across plans.
    pub seconds: i64,
    /// Sandbox seconds drawn from the included pool.
    pub pool_seconds: i64,
    /// Model credits drawn from the included pool, in nanocents.
    pub pool_nanocents: i64,
    /// Whole cents of billable overage.
    pub overage_cents: i64,
    /// Exact overage nanocents left after the whole cents.
    pub overage_remainder_nanocents: i64,
}

/// Allocation of one ledger entry.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct AgentChargeSplit {
    /// Sandbox seconds drawn from the included pool.
    pub pool_seconds: i64,
    /// Model cost covered by the Team pool, in nanocents.
    pub pool_nanocents: i64,
    /// Model cost covered by the user's trial, in nanocents.
    pub trial_nanocents: i64,
    /// Cost billed within the workspace's overage limit, in nanocents.
    pub overage_nanocents: i64,
    /// Cost Mokly pays beyond the allotted usage, in nanocents.
    pub absorbed_nanocents: i64,
}

/// Provider data kept for a metered model answer.
pub struct AgentModelUsage<'a> {
    /// Verified gateway turn ID.
    pub turn_id: &'a str,
    /// Verified gateway login ID.
    pub login_id: &'a str,
    /// Account whose trial pays on Free.
    pub payer: UserId,
    /// Model name supplied by the provider.
    pub model: Option<&'a str>,
    /// Reported input count.
    pub input_tokens: Option<i64>,
    /// Reported output count.
    pub output_tokens: Option<i64>,
    /// Reported cache hit count.
    pub cache_read_tokens: Option<i64>,
    /// Reported count of tokens written to the cache.
    pub cache_write_tokens: Option<i64>,
    /// Reported portion with a one-hour cache lifetime.
    pub cache_write_1h_tokens: Option<i64>,
    /// Provider usage object as captured JSON text.
    pub provider_usage: Option<&'a str>,
    /// Whether the gateway captured only part of the answer's usage.
    pub partial: bool,
}

/// What produced one agent usage charge.
pub enum AgentUsageSource<'a> {
    /// An answer on Mokly credits.
    Model(AgentModelUsage<'a>),
    /// A period of unpaused branch sandbox time.
    Sandbox {
        /// Branch whose sandbox was running.
        branch: Uuid,
        /// Caller identity shared by all slices of the interval.
        interval_id: Uuid,
        /// Recorded seconds.
        seconds: i64,
    },
}

/// One idempotent ledger entry.
pub struct AgentUsageEntry<'a> {
    /// Entry identity, stable across retries.
    pub id: Uuid,
    /// Workspace that incurred the usage.
    pub organization: OrganizationId,
    /// When the usage occurred.
    pub occurred_at: DateTime<Utc>,
    /// Model answer or sandbox interval.
    pub source: AgentUsageSource<'a>,
    /// Cost of tokens or sandbox time past the included seconds, in nanocents.
    pub cost_nanocents: i64,
    /// Allotment of the usage to pools, the trial, overage, and Mokly.
    pub split: AgentChargeSplit,
}

/// One positive whole-cent increment for the Stripe meter outbox.
pub struct AgentOverageReport {
    /// Stable report identifier, also used in the meter event.
    pub id: Uuid,
    /// Workspace to bill.
    pub organization: OrganizationId,
    /// Start of the period that incurred this overage.
    pub period_start: DateTime<Utc>,
    /// Whole cents to send.
    pub cents: i64,
    /// Time of the charge that made these cents reportable.
    pub occurred_at: DateTime<Utc>,
}

/// Query operations for serialized agent usage accounting.
#[unimock::unimock(api = AgentUsageQueriesMock)]
pub trait AgentUsageQueries {
    /// Read the workspace plan and limit without taking a row lock.
    fn agent_billing_settings(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<AgentBillingSettings>>;
    /// Lock the organization before any agent usage, limit or pool write.
    fn lock_agent_billing(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<AgentBillingSettings>>;
    /// Set the stored limit in whole US dollars.
    fn set_agent_overage_limit(
        &mut self,
        organization: OrganizationId,
        limit_usd: i32,
    ) -> Result<()>;
    /// Read the persisted pool period, if it has been observed.
    fn agent_pool_period(
        &mut self,
        organization: OrganizationId,
        start: DateTime<Utc>,
    ) -> Result<Option<AgentPoolPeriod>>;
    /// Read the latest stored Stripe period that contains an occurrence time.
    fn agent_stripe_period_at(
        &mut self,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<Option<AgentPoolPeriod>>;
    /// Save the pool period under the organization lock.
    fn save_agent_pool_period(
        &mut self,
        organization: OrganizationId,
        period: &AgentPoolPeriod,
    ) -> Result<()>;
    /// Sum ledger entries in the half-open time range.
    fn agent_usage_totals(
        &mut self,
        organization: OrganizationId,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
    ) -> Result<AgentUsageTotals>;
    /// Read the split of an existing entry in this workspace.
    fn agent_charge_split(
        &mut self,
        organization: OrganizationId,
        id: Uuid,
    ) -> Result<Option<AgentChargeSplit>>;
    /// Read the saved slices of a sandbox interval in occurrence order.
    fn sandbox_charge_slices(
        &mut self,
        organization: OrganizationId,
        interval_id: Uuid,
    ) -> Result<Vec<(DateTime<Utc>, AgentChargeSplit)>>;
    /// Insert the entry if its ID is new, returning whether it was inserted.
    fn insert_agent_usage(&mut self, entry: &AgentUsageEntry<'_>) -> Result<bool>;
    /// Read a user's trial spend without initializing or locking the row.
    fn trial_credit_spent(&mut self, user: UserId) -> Result<i64>;
    /// Initialize and lock the user's trial spend across all Free workspaces.
    fn lock_trial_credit(&mut self, user: UserId) -> Result<i64>;
    /// Set the trial spend while its row stays locked.
    fn set_trial_credit_spent(&mut self, user: UserId, spent_nanocents: i64) -> Result<()>;
    /// Queue a whole-cent increment in the same transaction as its charge.
    fn insert_agent_overage_report(&mut self, report: &AgentOverageReport) -> Result<()>;
}
