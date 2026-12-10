//! Charge the answer of a held request to the credits that its hold took.
//!
//! A hold records the credits that it takes: the payer's trial credit, or the
//! pool and the overage room of one Team period, with the pool's credits and
//! the overage limit that it counted. Its answer charges those credits at the
//! time of its request's start, whatever changed since: the plan, the end or
//! the renewal of the period, the Editor seats or the overage limit. Editor
//! seats added since also pay, and so does a higher limit while the period is
//! still the subscription's current one. Only the overage stop of a workspace
//! delete still stops its overage.
//!
//! A hold outlives a delete of its workspace. Its answer then spends a trial
//! hold's trial credit with no ledger entry, because a ledger entry needs its
//! workspace, and Mokly absorbs a pool hold's answer.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_credit_holds::{AgentCreditHold, HeldCredits, HeldPool};
use mkc_store_interface::agent_usage::{
    AgentBillingSettings, AgentChargeSplit, AgentPoolPeriod, AgentUsageEntry,
};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::entitlements::DatabaseEntitlements;
use crate::error::{ErrorResultExt, Result};
use crate::overage_price::VerifiedOveragePrice;

use super::charge::{insert_entry, model_entry, record_charge, spend_trial, split_on_trial};
use super::model::ModelUsage;
use super::period::team_included;
use super::pool::PoolSnapshot;

impl DatabaseEntitlements {
    /// Charge the answer of the request of `hold` to the credits that the
    /// hold took, at the time of the request's start, under the lock of its
    /// workspace while the workspace exists.
    pub(crate) fn charge_held(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        hold: &AgentCreditHold,
        usage: &ModelUsage,
    ) -> Result<AgentChargeSplit> {
        let entry = model_entry(
            entry_id,
            hold.organization,
            hold.payer,
            usage,
            hold.created_at,
        );
        let settings = queries
            .lock_agent_billing(hold.organization)
            .context("lock the workspace of a held answer")?;
        match (hold.credits, settings) {
            (HeldCredits::Trial, settings) => {
                charge_trial(queries, entry, hold.payer, settings.is_some())
            }
            (HeldCredits::Pool(pool), Some(settings)) => {
                let overage = self.current_overage();
                let snapshot = PoolSnapshot::held(
                    queries,
                    hold.organization,
                    &settings,
                    &pool,
                    hold.created_at,
                    overage.as_ref(),
                )?;
                Ok(record_charge(queries, entry, snapshot)?.split)
            }
            (HeldCredits::Pool(_), None) => {
                tracing::warn!(
                    organization = %hold.organization,
                    absorbed_nanocents = entry.cost_nanocents,
                    "absorbed a held answer of a deleted workspace"
                );
                Ok(AgentChargeSplit {
                    absorbed_nanocents: entry.cost_nanocents,
                    ..AgentChargeSplit::default()
                })
            }
        }
    }
}

/// Spend the trial credit of `payer` on a held answer, with a ledger entry
/// while its workspace exists.
fn charge_trial(
    queries: &mut dyn Queries,
    mut entry: AgentUsageEntry<'_>,
    payer: UserId,
    workspace: bool,
) -> Result<AgentChargeSplit> {
    if workspace
        && let Some(split) = queries
            .agent_charge_split(entry.organization, entry.id)
            .context("check for an existing usage charge")?
    {
        return Ok(split);
    }
    let spent = queries
        .lock_trial_credit(payer)
        .context("lock payer trial credit")?;
    split_on_trial(&mut entry, spent);
    if workspace {
        insert_entry(queries, &entry)?;
    }
    spend_trial(queries, payer, spent, entry.split.trial_nanocents)?;
    Ok(entry.split)
}

impl PoolSnapshot {
    /// The Team period, the pool's credits and the overage limit that a new
    /// pool hold counts, so that its answer charges them.
    pub(super) fn held_pool(&self) -> HeldPool {
        HeldPool {
            period_start: self.period.start,
            period_end: self.period.end,
            stripe_period: self.period.stripe_period,
            included_nanocents: self.period.included_nanocents,
            overage_limit_cents: if self.accepts_overage {
                self.limit_cents
            } else {
                0
            },
        }
    }

    /// The Team period of `pool` as the charge of its hold's answer reads it,
    /// at `at`, the start of the request: the period's saved row, which can
    /// hold a newer end, and its totals; at least the pool's credits and the
    /// overage limit that the hold counted; and the larger limit of now while
    /// the period is still the subscription's current one and Stripe can bill
    /// its overage. A renewed or replaced period keeps the counted limit only.
    fn held(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        settings: &AgentBillingSettings,
        pool: &HeldPool,
        at: DateTime<Utc>,
        overage: Option<&VerifiedOveragePrice>,
    ) -> Result<Self> {
        let saved = queries
            .agent_pool_period(organization, pool.period_start)
            .context("read the pool period of a hold")?
            .filter(|saved| saved.stripe_period == pool.stripe_period);
        let (included_seconds, included_nanocents) = team_included(queries, organization)?;
        let period = AgentPoolPeriod {
            start: pool.period_start,
            end: saved.map_or(pool.period_end, |saved| saved.end),
            stripe_period: pool.stripe_period,
            included_seconds,
            included_nanocents,
            reported_cents: saved.map_or(0, |saved| saved.reported_cents),
        };
        let totals = queries
            .agent_usage_totals(organization, period.start, period.end)
            .context("read agent usage totals")?;
        let subscription = queries
            .billing_subscription(organization)
            .context("read subscription for a held answer")?;
        let current = subscription.as_ref().filter(|binding| {
            binding
                .current_period_start
                .is_some_and(|start| start <= pool.period_start)
        });
        let billable_now = pool.stripe_period
            && overage
                .zip(current)
                .is_some_and(|(price, binding)| price.can_bill(binding, at));
        let limit_now = if billable_now {
            i64::from(settings.overage_limit_usd) * 100
        } else {
            0
        };
        Ok(Self {
            period,
            totals,
            plan: Plan::Team,
            limit_cents: limit_now.max(pool.overage_limit_cents),
            accepts_overage: !settings.overage_stopped
                && (billable_now || pool.overage_limit_cents > 0),
            held_included_nanocents: pool.included_nanocents,
        })
    }
}
