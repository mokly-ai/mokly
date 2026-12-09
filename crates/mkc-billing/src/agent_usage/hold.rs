//! Hold the largest cost of a model request on the Mokly credits of its payer.
//!
//! A hold takes the whole largest cost of its request, and counts against the
//! credits that are left until the request's answer ends it or it expires. A
//! request starts only while the payer's other holds leave a credit. An end
//! or a charge never raises the sum of the holds, so in any order of starts,
//! ends and charges the requests that run at once for one payer pass the
//! payer's credits by less than one request's largest cost. The hold records
//! the credits that it takes, and its answer charges them, so a change of the
//! credits while the request runs keeps the bound.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_credit_holds::{AgentCreditHold, HeldCredits};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::entitlements::DatabaseEntitlements;
use crate::error::{ErrorResultExt, Result};

use super::pool::PoolSnapshot;

/// How long a hold counts when no answer ends it. It covers the longest
/// model answer.
pub const HOLD_LIFETIME: TimeDelta = TimeDelta::hours(2);
/// How long an expired hold stays, so that a late usage record still finds
/// the payer of its request.
const EXPIRED_HOLD_KEPT: TimeDelta = TimeDelta::days(1);

/// A model request on Mokly credits whose largest cost Mokly holds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CreditHoldRequest {
    /// The gateway's ID of the request.
    pub request_id: Uuid,
    /// The turn that sends the request.
    pub turn_id: Uuid,
    /// The workspace of the turn.
    pub organization: OrganizationId,
    /// The starter of the turn's session.
    pub payer: UserId,
    /// The largest cost of the request in nanocents.
    pub largest_cost_nanocents: i64,
    /// When the request starts.
    pub at: DateTime<Utc>,
}

/// The outcome of a hold.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CreditHold {
    /// Mokly holds this many nanocents for the request.
    Held(i64),
    /// The payer's other holds leave no Mokly credit.
    Busy,
    /// The payer's Mokly credits are spent.
    Spent,
}

impl DatabaseEntitlements {
    /// Hold the whole largest cost of `request` under the lock of its
    /// workspace, and on Free under the lock of its payer's trial credit,
    /// while the payer's other holds leave a credit.
    pub(crate) fn hold(
        &self,
        queries: &mut dyn Queries,
        request: &CreditHoldRequest,
    ) -> Result<CreditHold> {
        let overage = self.current_overage();
        let snapshot =
            PoolSnapshot::for_update(queries, request.organization, request.at, overage.as_ref())?;
        let trial = snapshot.plan == Plan::Free;
        let available = snapshot.mokly_credits_left(|| {
            queries
                .lock_trial_credit(request.payer)
                .context("lock payer trial credit")
        })?;
        let held = if trial {
            queries
                .agent_trial_holds(request.payer, request.at)
                .context("sum payer trial holds")?
        } else {
            queries
                .agent_pool_holds(request.organization, request.at)
                .context("sum workspace pool holds")?
        };
        if available <= 0 {
            return Ok(CreditHold::Spent);
        }
        if held >= available {
            return Ok(CreditHold::Busy);
        }
        let nanocents = request.largest_cost_nanocents.max(1);
        queries
            .prune_agent_credit_holds(
                request.organization,
                request.payer,
                request.at - EXPIRED_HOLD_KEPT,
            )
            .context("prune expired holds")?;
        queries
            .insert_agent_credit_hold(&AgentCreditHold {
                request_id: request.request_id,
                organization: request.organization,
                payer: request.payer,
                turn_id: request.turn_id,
                credits: if trial {
                    HeldCredits::Trial
                } else {
                    HeldCredits::Pool(snapshot.held_pool())
                },
                nanocents,
                created_at: request.at,
                expires_at: request.at + HOLD_LIFETIME,
            })
            .context("hold Mokly credits")?;
        Ok(CreditHold::Held(nanocents))
    }
}
