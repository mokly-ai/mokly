//! Postgres queries for the agent usage ledger and its pools.

mod row;
mod totals;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_overage::agent_overage_reports;
use mkc_db::schema::agent_usage::{agent_pool_periods, agent_trial_credits, agent_usage_entries};
use mkc_db::schema::platform::organizations;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::agent_usage::{
    AgentBillingSettings, AgentChargeSplit, AgentOverageReport, AgentPoolPeriod, AgentUsageEntry,
    AgentUsageQueries, AgentUsageTotals,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use self::row::{EntryRow, PeriodRow, SplitRow};

impl AgentUsageQueries for PgQueries<'_> {
    fn agent_billing_settings(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<AgentBillingSettings>> {
        let row = organizations::table
            .find(organization.0)
            .select((
                organizations::plan,
                organizations::agent_overage_limit_usd,
                organizations::agent_overage_stopped_at.is_not_null(),
            ))
            .first::<(String, i32, bool)>(self.connection)
            .optional()
            .context("read organization agent billing")?;
        billing_settings(row)
    }

    fn lock_agent_billing(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<AgentBillingSettings>> {
        let row = organizations::table
            .find(organization.0)
            .select((
                organizations::plan,
                organizations::agent_overage_limit_usd,
                organizations::agent_overage_stopped_at.is_not_null(),
            ))
            .for_update()
            .first::<(String, i32, bool)>(self.connection)
            .optional()
            .context("lock organization agent billing")?;
        billing_settings(row)
    }

    fn set_agent_overage_limit(
        &mut self,
        organization: OrganizationId,
        limit_usd: i32,
    ) -> Result<()> {
        diesel::update(organizations::table.find(organization.0))
            .set(organizations::agent_overage_limit_usd.eq(limit_usd))
            .execute(self.connection)
            .context("set agent overage limit")?;
        Ok(())
    }

    fn agent_pool_period(
        &mut self,
        organization: OrganizationId,
        start: DateTime<Utc>,
    ) -> Result<Option<AgentPoolPeriod>> {
        agent_pool_periods::table
            .find((organization.0, start))
            .select(PeriodRow::as_select())
            .first(self.connection)
            .optional()
            .context("read agent pool period")
            .map(|period| period.map(PeriodRow::dto))
    }

    fn agent_stripe_period_at(
        &mut self,
        organization: OrganizationId,
        at: DateTime<Utc>,
    ) -> Result<Option<AgentPoolPeriod>> {
        agent_pool_periods::table
            .filter(agent_pool_periods::organization_id.eq(organization.0))
            .filter(agent_pool_periods::stripe_period)
            .filter(agent_pool_periods::period_start.le(at))
            .filter(agent_pool_periods::period_end.gt(at))
            .order(agent_pool_periods::period_start.desc())
            .select(PeriodRow::as_select())
            .first(self.connection)
            .optional()
            .context("read Stripe pool period at usage time")
            .map(|period| period.map(PeriodRow::dto))
    }

    fn save_agent_pool_period(
        &mut self,
        organization: OrganizationId,
        period: &AgentPoolPeriod,
    ) -> Result<()> {
        let row = PeriodRow::record(organization, period);
        diesel::insert_into(agent_pool_periods::table)
            .values(&row)
            .on_conflict((
                agent_pool_periods::organization_id,
                agent_pool_periods::period_start,
            ))
            .do_update()
            .set(&row)
            .execute(self.connection)
            .context("save agent pool period")?;
        Ok(())
    }

    fn agent_usage_totals(
        &mut self,
        organization: OrganizationId,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
    ) -> Result<AgentUsageTotals> {
        totals::read(self.connection, organization, start, end)
    }

    fn agent_charge_split(
        &mut self,
        organization: OrganizationId,
        id: Uuid,
    ) -> Result<Option<AgentChargeSplit>> {
        agent_usage_entries::table
            .find(id)
            .filter(agent_usage_entries::organization_id.eq(organization.0))
            .select(SplitRow::as_select())
            .first(self.connection)
            .optional()
            .context("read agent charge split")
            .map(|split| split.map(SplitRow::dto))
    }

    fn sandbox_charge_slices(
        &mut self,
        organization: OrganizationId,
        interval_id: Uuid,
    ) -> Result<Vec<(DateTime<Utc>, AgentChargeSplit)>> {
        agent_usage_entries::table
            .filter(agent_usage_entries::organization_id.eq(organization.0))
            .filter(agent_usage_entries::sandbox_interval_id.eq(interval_id))
            .order(agent_usage_entries::occurred_at)
            .select((agent_usage_entries::occurred_at, SplitRow::as_select()))
            .load::<(DateTime<Utc>, SplitRow)>(self.connection)
            .context("read saved sandbox interval slices")
            .map(|rows| rows.into_iter().map(|(at, row)| (at, row.dto())).collect())
    }

    fn insert_agent_usage(&mut self, entry: &AgentUsageEntry<'_>) -> Result<bool> {
        diesel::insert_into(agent_usage_entries::table)
            .values(EntryRow::record(entry))
            .on_conflict(agent_usage_entries::id)
            .do_nothing()
            .execute(self.connection)
            .context("insert agent usage entry")
            .map(|count| count == 1)
    }

    fn trial_credit_spent(&mut self, user: UserId) -> Result<i64> {
        agent_trial_credits::table
            .find(user.0)
            .select(agent_trial_credits::spent_nanocents)
            .first(self.connection)
            .optional()
            .context("read agent trial spend")
            .map(Option::unwrap_or_default)
    }

    fn lock_trial_credit(&mut self, user: UserId) -> Result<i64> {
        diesel::insert_into(agent_trial_credits::table)
            .values(agent_trial_credits::user_id.eq(user.0))
            .on_conflict(agent_trial_credits::user_id)
            .do_nothing()
            .execute(self.connection)
            .context("initialize agent trial credit")?;
        agent_trial_credits::table
            .find(user.0)
            .select(agent_trial_credits::spent_nanocents)
            .for_update()
            .first(self.connection)
            .context("lock agent trial credit")
    }

    fn set_trial_credit_spent(&mut self, user: UserId, spent_nanocents: i64) -> Result<()> {
        diesel::update(agent_trial_credits::table.find(user.0))
            .set(agent_trial_credits::spent_nanocents.eq(spent_nanocents))
            .execute(self.connection)
            .context("save agent trial credit spend")?;
        Ok(())
    }

    fn insert_agent_overage_report(&mut self, report: &AgentOverageReport) -> Result<()> {
        diesel::insert_into(agent_overage_reports::table)
            .values((
                agent_overage_reports::id.eq(report.id),
                agent_overage_reports::organization_id.eq(report.organization.0),
                agent_overage_reports::period_start.eq(report.period_start),
                agent_overage_reports::cents.eq(report.cents),
                agent_overage_reports::occurred_at.eq(report.occurred_at),
                agent_overage_reports::due_at.eq(report.occurred_at),
            ))
            .execute(self.connection)
            .context("queue agent overage report")?;
        Ok(())
    }
}

fn billing_settings(row: Option<(String, i32, bool)>) -> Result<Option<AgentBillingSettings>> {
    row.map(|(plan, overage_limit_usd, overage_stopped)| {
        Ok(AgentBillingSettings {
            plan: plan.parse().context("decode plan")?,
            overage_limit_usd,
            overage_stopped,
        })
    })
    .transpose()
}
