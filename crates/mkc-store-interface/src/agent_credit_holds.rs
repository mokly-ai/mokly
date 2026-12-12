//! Holds of Mokly credits that the model gateway takes before it forwards a
//! request of a turn on Mokly credits.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use uuid::Uuid;

use crate::error::Result;

/// One hold of the largest cost of a model request.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentCreditHold {
    /// The gateway's ID of the request, which its usage record also carries.
    pub request_id: Uuid,
    /// The workspace of the turn when the request started. The hold keeps it
    /// after a delete of the workspace.
    pub organization: OrganizationId,
    /// The member whose trial credit, or whose workspace pool, pays.
    pub payer: UserId,
    /// The turn that sent the request.
    pub turn_id: Uuid,
    /// The Mokly credits that the hold takes, which its answer charges.
    pub credits: HeldCredits,
    /// The held amount in nanocents, above zero.
    pub nanocents: i64,
    /// When the request started.
    pub created_at: DateTime<Utc>,
    /// When the hold stops counting, also when no answer ended it.
    pub expires_at: DateTime<Utc>,
}

/// The Mokly credits that a hold takes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HeldCredits {
    /// The payer's trial credit, as on Free.
    Trial,
    /// The pool and the overage room of one Team period, as on Team.
    Pool(HeldPool),
}

/// The Team period whose pool and overage room a hold takes, with the
/// amounts that the hold counted when its request started.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HeldPool {
    /// Inclusive start of the period, which keys its pool period row.
    pub period_start: DateTime<Utc>,
    /// Exclusive end of the period when the request started.
    pub period_end: DateTime<Utc>,
    /// Whether the period comes from a Stripe subscription.
    pub stripe_period: bool,
    /// The pool's model credits in nanocents for the Editor seats of that
    /// moment.
    pub included_nanocents: i64,
    /// The owner's overage limit in cents that the hold counted, or zero when
    /// the workspace had no overage room.
    pub overage_limit_cents: i64,
}

/// Queries for the holds of Mokly credits.
///
/// A caller locks the workspace, and on Free the payer's trial credit,
/// before it sums the holds and adds one, so that two holds of one payer
/// never pass the credits that are left.
#[unimock::unimock(api = AgentCreditHoldsMock)]
pub trait AgentCreditHolds {
    /// Insert a hold under a new request ID.
    fn insert_agent_credit_hold(&mut self, hold: &AgentCreditHold) -> Result<()>;
    /// Sum the workspace's pool holds that still count at `at`.
    fn agent_pool_holds(&mut self, organization: OrganizationId, at: DateTime<Utc>) -> Result<i64>;
    /// Sum the payer's trial holds, across workspaces, that still count at
    /// `at`, also those of a deleted workspace.
    fn agent_trial_holds(&mut self, payer: UserId, at: DateTime<Utc>) -> Result<i64>;
    /// Read the hold of a request, also after its expiry, or `None`.
    fn agent_credit_hold(&mut self, request_id: Uuid) -> Result<Option<AgentCreditHold>>;
    /// Delete the hold of a request, if it exists.
    fn delete_agent_credit_hold(&mut self, request_id: Uuid) -> Result<()>;
    /// Delete the holds of the workspace, and the payer's holds in any
    /// workspace, deleted ones included, that expired before
    /// `expired_before`.
    fn prune_agent_credit_holds(
        &mut self,
        organization: OrganizationId,
        payer: UserId,
        expired_before: DateTime<Utc>,
    ) -> Result<()>;
}
