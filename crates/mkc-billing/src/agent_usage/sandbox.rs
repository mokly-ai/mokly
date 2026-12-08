//! Charge a running sandbox interval across pool boundaries.

use chrono::{DateTime, Utc};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_usage::{AgentChargeSplit, AgentUsageEntry, AgentUsageSource};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::entitlements::DatabaseEntitlements;
use crate::error::{ErrorResultExt, Result};

use super::charge::{AgentCharge, record_charge};
use super::pool::PoolSnapshot;

impl DatabaseEntitlements {
    /// Charge unpaused sandbox time in the caller's serializable transaction.
    /// Return the combined allocation and the pool of the final slice.
    pub fn charge_sandbox_time(
        &self,
        queries: &mut dyn Queries,
        interval_id: Uuid,
        organization: OrganizationId,
        branch: Uuid,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
    ) -> Result<AgentCharge> {
        let overage = self.current_overage();
        let overage = overage.as_ref();
        let mut snapshot = PoolSnapshot::for_update(queries, organization, start, overage)?;
        let saved = queries
            .sandbox_charge_slices(organization, interval_id)
            .context("read a recorded sandbox interval")?;
        let mut total = AgentChargeSplit::default();
        if let Some(&(last_at, _)) = saved.last() {
            for (_, split) in saved {
                accumulate(&mut total, split);
            }
            let pool = PoolSnapshot::for_update(queries, organization, last_at, overage)?.view();
            return Ok(AgentCharge { split: total, pool });
        }
        if end <= start {
            return Ok(AgentCharge {
                split: total,
                pool: snapshot.view(),
            });
        }

        let mut at = start;
        loop {
            let slice_end = end.min(snapshot.period.end);
            let seconds = (slice_end - start).num_seconds() - (at - start).num_seconds();
            let id = Uuid::new_v5(
                &interval_id,
                &snapshot.period.start.timestamp_micros().to_be_bytes(),
            );
            let charge = record_charge(
                queries,
                AgentUsageEntry {
                    id,
                    organization,
                    occurred_at: at,
                    source: AgentUsageSource::Sandbox {
                        branch,
                        interval_id,
                        seconds,
                    },
                    cost_nanocents: 0,
                    split: AgentChargeSplit::default(),
                },
                snapshot,
            )?;
            accumulate(&mut total, charge.split);
            if slice_end == end {
                return Ok(AgentCharge {
                    split: total,
                    pool: charge.pool,
                });
            }
            at = slice_end;
            snapshot = PoolSnapshot::for_update(queries, organization, at, overage)?;
        }
    }
}

fn accumulate(total: &mut AgentChargeSplit, slice: AgentChargeSplit) {
    total.pool_seconds = total.pool_seconds.saturating_add(slice.pool_seconds);
    total.pool_nanocents = total.pool_nanocents.saturating_add(slice.pool_nanocents);
    total.trial_nanocents = total.trial_nanocents.saturating_add(slice.trial_nanocents);
    total.overage_nanocents = total
        .overage_nanocents
        .saturating_add(slice.overage_nanocents);
    total.absorbed_nanocents = total
        .absorbed_nanocents
        .saturating_add(slice.absorbed_nanocents);
}
