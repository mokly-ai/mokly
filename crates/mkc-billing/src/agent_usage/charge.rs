//! Allocate one usage entry and queue its whole-cent overage atomically.

use chrono::{DateTime, Utc};
use mkc_domain::billing::CATALOGUE;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_usage::{
    AgentChargeSplit, AgentModelUsage, AgentOverageReport, AgentUsageEntry, AgentUsageSource,
};
use mkc_store_interface::store::Queries;
use thiserror::Error;
use uuid::Uuid;

use crate::entitlements::DatabaseEntitlements;
use crate::error::{Error, ErrorResultExt, Result};

use super::model::ModelUsage;
use super::pool::{AgentPool, PoolSnapshot, trial_left};
use super::pricing::{NANOCENTS_PER_CENT, model_cost_nanocents};

const NANOCENTS_PER_SANDBOX_SECOND: i64 =
    CATALOGUE.agent_pools.overage_minute_millicents as i64 * 1_000_000 / 60;

/// The committed allocation and the resulting pool state.
#[derive(Debug, PartialEq, Eq)]
pub struct AgentCharge {
    /// Allocation stored with the ledger entry.
    pub split: AgentChargeSplit,
    /// Pool state that reflects the entry.
    pub pool: AgentPool,
}

impl DatabaseEntitlements {
    /// Charge an answer on Mokly credits in the caller's serializable transaction.
    pub fn charge_model_usage(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        organization: OrganizationId,
        payer: UserId,
        usage: &ModelUsage,
        at: DateTime<Utc>,
    ) -> Result<AgentCharge> {
        let tokens = usage.tokens;
        self.charge(
            queries,
            AgentUsageEntry {
                id: entry_id,
                organization,
                occurred_at: at,
                source: AgentUsageSource::Model(AgentModelUsage {
                    turn_id: &usage.turn_id,
                    login_id: &usage.login_id,
                    payer,
                    model: usage.model.as_deref(),
                    input_tokens: tokens.input.map(count),
                    output_tokens: tokens.output.map(count),
                    cache_read_tokens: tokens.cache_read.map(count),
                    cache_write_tokens: tokens.cache_write.map(count),
                    cache_write_1h_tokens: tokens.cache_write_1h.map(count),
                    provider_usage: usage.provider_usage.as_deref(),
                    partial: usage.partial,
                }),
                cost_nanocents: model_cost_nanocents(usage),
                split: AgentChargeSplit::default(),
            },
        )
    }

    /// Charge unpaused sandbox time in the caller's serializable transaction.
    pub fn charge_sandbox_time(
        &self,
        queries: &mut dyn Queries,
        entry_id: Uuid,
        organization: OrganizationId,
        branch: Uuid,
        seconds: u64,
        at: DateTime<Utc>,
    ) -> Result<AgentCharge> {
        self.charge(
            queries,
            AgentUsageEntry {
                id: entry_id,
                organization,
                occurred_at: at,
                source: AgentUsageSource::Sandbox {
                    branch,
                    seconds: count(seconds),
                },
                cost_nanocents: 0,
                split: AgentChargeSplit::default(),
            },
        )
    }

    fn charge(
        &self,
        queries: &mut dyn Queries,
        mut entry: AgentUsageEntry<'_>,
    ) -> Result<AgentCharge> {
        let mut snapshot = PoolSnapshot::read(
            queries,
            entry.organization,
            entry.occurred_at,
            self.overage_verified,
        )?;
        if let Some(split) = queries
            .agent_charge_split(entry.organization, entry.id)
            .context("check for an existing usage charge")?
        {
            return Ok(AgentCharge {
                split,
                pool: snapshot.view(),
            });
        }
        let trial = match (&entry.source, snapshot.plan) {
            (AgentUsageSource::Model(usage), Plan::Free) => Some((
                usage.payer,
                queries
                    .lock_trial_credit(usage.payer)
                    .context("lock payer trial credit")?,
            )),
            _ => None,
        };
        allocate(&mut entry, &snapshot, trial.map(|(_, spent)| spent));
        if !queries
            .insert_agent_usage(&entry)
            .context("record agent usage charge")?
        {
            return Err(Error::internal(ChargeIdentityConflict));
        }
        if let Some((user, spent)) = trial
            && entry.split.trial_nanocents > 0
        {
            queries
                .set_trial_credit_spent(user, spent + entry.split.trial_nanocents)
                .context("spend agent trial credit")?;
        }
        snapshot.record(queries, &entry)?;
        Ok(AgentCharge {
            split: entry.split,
            pool: snapshot.view(),
        })
    }
}

fn count(count: u64) -> i64 {
    i64::try_from(count).unwrap_or(i64::MAX)
}

fn allocate(entry: &mut AgentUsageEntry<'_>, snapshot: &PoolSnapshot, trial_spent: Option<i64>) {
    let split = &mut entry.split;
    match (&entry.source, trial_spent) {
        (AgentUsageSource::Sandbox { seconds, .. }, _) => {
            split.pool_seconds = (*seconds).min(snapshot.seconds_left());
            entry.cost_nanocents =
                (seconds - split.pool_seconds).saturating_mul(NANOCENTS_PER_SANDBOX_SECOND);
        }
        (AgentUsageSource::Model(_), Some(spent)) => {
            split.trial_nanocents = entry.cost_nanocents.min(trial_left(spent));
        }
        (AgentUsageSource::Model(_), None) => {
            split.pool_nanocents = entry.cost_nanocents.min(snapshot.credits_left());
        }
    }
    let remainder = entry.cost_nanocents - split.pool_nanocents - split.trial_nanocents;
    split.overage_nanocents = remainder.min(snapshot.overage_room());
    split.absorbed_nanocents = remainder - split.overage_nanocents;
}

impl PoolSnapshot {
    fn record(&mut self, queries: &mut dyn Queries, entry: &AgentUsageEntry<'_>) -> Result<()> {
        if let AgentUsageSource::Sandbox { seconds, .. } = entry.source {
            self.totals.seconds = self.totals.seconds.saturating_add(seconds);
        }
        let split = entry.split;
        self.totals.pool_seconds = self.totals.pool_seconds.saturating_add(split.pool_seconds);
        self.totals.pool_nanocents = self
            .totals
            .pool_nanocents
            .saturating_add(split.pool_nanocents);
        if split.overage_nanocents == 0 {
            return Ok(());
        }
        let subcent =
            self.totals.overage_remainder_nanocents + split.overage_nanocents % NANOCENTS_PER_CENT;
        self.totals.overage_cents +=
            split.overage_nanocents / NANOCENTS_PER_CENT + subcent / NANOCENTS_PER_CENT;
        self.totals.overage_remainder_nanocents = subcent % NANOCENTS_PER_CENT;
        let new_cents = self.totals.overage_cents - self.period.reported_cents;
        if new_cents > 0 {
            queries
                .insert_agent_overage_report(&AgentOverageReport {
                    id: entry.id,
                    organization: entry.organization,
                    period_start: self.period.start,
                    cents: new_cents,
                    occurred_at: entry.occurred_at,
                })
                .context("queue whole-cent agent overage")?;
            self.period.reported_cents = self.totals.overage_cents;
            queries
                .save_agent_pool_period(entry.organization, &self.period)
                .context("advance reported agent overage")?;
        }
        Ok(())
    }
}

#[derive(Debug, Error)]
#[error("[mkc-billing/agent_usage] the usage entry ID belongs to another workspace")]
struct ChargeIdentityConflict;
