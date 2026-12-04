//! Private Diesel row mappings for agent usage records.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_usage::{agent_pool_periods, agent_usage_entries};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_usage::{
    AgentChargeSplit, AgentModelUsage, AgentPoolPeriod, AgentUsageEntry, AgentUsageSource,
};
use uuid::Uuid;

#[derive(Queryable, Selectable, Insertable, AsChangeset)]
#[diesel(table_name = agent_pool_periods)]
#[diesel(primary_key(organization_id, period_start))]
pub(super) struct PeriodRow {
    organization_id: Uuid,
    period_start: DateTime<Utc>,
    period_end: DateTime<Utc>,
    stripe_period: bool,
    included_seconds: i64,
    included_nanocents: i64,
    reported_cents: i64,
}

impl PeriodRow {
    pub(super) fn dto(self) -> AgentPoolPeriod {
        AgentPoolPeriod {
            start: self.period_start,
            end: self.period_end,
            stripe_period: self.stripe_period,
            included_seconds: self.included_seconds,
            included_nanocents: self.included_nanocents,
            reported_cents: self.reported_cents,
        }
    }

    pub(super) fn record(organization: OrganizationId, period: &AgentPoolPeriod) -> Self {
        Self {
            organization_id: organization.0,
            period_start: period.start,
            period_end: period.end,
            stripe_period: period.stripe_period,
            included_seconds: period.included_seconds,
            included_nanocents: period.included_nanocents,
            reported_cents: period.reported_cents,
        }
    }
}

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = agent_usage_entries)]
pub(super) struct SplitRow {
    pool_seconds: i64,
    pool_nanocents: i64,
    trial_nanocents: i64,
    overage_nanocents: i64,
    absorbed_nanocents: i64,
}

impl SplitRow {
    pub(super) fn dto(self) -> AgentChargeSplit {
        AgentChargeSplit {
            pool_seconds: self.pool_seconds,
            pool_nanocents: self.pool_nanocents,
            trial_nanocents: self.trial_nanocents,
            overage_nanocents: self.overage_nanocents,
            absorbed_nanocents: self.absorbed_nanocents,
        }
    }

    fn record(split: AgentChargeSplit) -> Self {
        Self {
            pool_seconds: split.pool_seconds,
            pool_nanocents: split.pool_nanocents,
            trial_nanocents: split.trial_nanocents,
            overage_nanocents: split.overage_nanocents,
            absorbed_nanocents: split.absorbed_nanocents,
        }
    }
}

#[derive(Insertable)]
#[diesel(table_name = agent_usage_entries)]
#[diesel(treat_none_as_default_value = false)]
pub(super) struct EntryRow<'a> {
    id: Uuid,
    organization_id: Uuid,
    occurred_at: DateTime<Utc>,
    kind: &'static str,
    cost_nanocents: i64,
    agent_branch_id: Option<Uuid>,
    sandbox_interval_id: Option<Uuid>,
    seconds: Option<i64>,
    #[diesel(embed)]
    model: ModelRow<'a>,
    #[diesel(embed)]
    split: SplitRow,
}

impl<'a> EntryRow<'a> {
    pub(super) fn record(entry: &AgentUsageEntry<'a>) -> Self {
        let (kind, model, agent_branch_id, sandbox_interval_id, seconds) = match &entry.source {
            AgentUsageSource::Model(value) => ("model", ModelRow::record(value), None, None, None),
            AgentUsageSource::Sandbox {
                branch,
                interval_id,
                seconds,
            } => (
                "sandbox",
                ModelRow::default(),
                Some(*branch),
                Some(*interval_id),
                Some(*seconds),
            ),
        };
        Self {
            id: entry.id,
            organization_id: entry.organization.0,
            occurred_at: entry.occurred_at,
            kind,
            cost_nanocents: entry.cost_nanocents,
            agent_branch_id,
            sandbox_interval_id,
            seconds,
            model,
            split: SplitRow::record(entry.split),
        }
    }
}

#[derive(Default, Insertable)]
#[diesel(table_name = agent_usage_entries)]
#[diesel(treat_none_as_default_value = false)]
pub(super) struct ModelRow<'a> {
    turn_id: Option<&'a str>,
    login_id: Option<&'a str>,
    payer_user_id: Option<Uuid>,
    model: Option<&'a str>,
    input_tokens: Option<i64>,
    output_tokens: Option<i64>,
    cache_read_tokens: Option<i64>,
    cache_write_tokens: Option<i64>,
    cache_write_1h_tokens: Option<i64>,
    provider_usage: Option<&'a str>,
    partial: Option<bool>,
}

impl<'a> ModelRow<'a> {
    fn record(value: &AgentModelUsage<'a>) -> Self {
        Self {
            turn_id: Some(value.turn_id),
            login_id: Some(value.login_id),
            payer_user_id: Some(value.payer.0),
            model: value.model,
            input_tokens: value.input_tokens,
            output_tokens: value.output_tokens,
            cache_read_tokens: value.cache_read_tokens,
            cache_write_tokens: value.cache_write_tokens,
            cache_write_1h_tokens: value.cache_write_1h_tokens,
            provider_usage: value.provider_usage,
            partial: Some(value.partial),
        }
    }
}
