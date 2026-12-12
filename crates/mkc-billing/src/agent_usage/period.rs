//! Resolve the usage period and its included amounts.

use chrono::{DateTime, Datelike, Months, Utc};
use mkc_domain::billing::CATALOGUE;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_usage::AgentPoolPeriod;
use mkc_store_interface::billing_subscription::BillingSubscription;
use mkc_store_interface::store::Queries;
use thiserror::Error;

use crate::error::{Error, ErrorResultExt, Result};

use super::pricing::NANOCENTS_PER_CENT;

#[derive(Clone, Copy)]
pub(super) enum PeriodSource {
    Calendar,
    Stripe,
    SavedStripe(AgentPoolPeriod),
    MissingStart,
}

impl PeriodSource {
    pub(super) fn is_stripe(self) -> bool {
        matches!(self, Self::Stripe | Self::SavedStripe(_))
    }
}

pub(super) struct Period {
    pub(super) plan: Plan,
    pub(super) start: DateTime<Utc>,
    pub(super) end: DateTime<Utc>,
    pub(super) source: PeriodSource,
}

impl Period {
    pub(super) fn resolve(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        plan: Plan,
        subscription: Option<&BillingSubscription>,
        at: DateTime<Utc>,
    ) -> Result<Self> {
        if plan == Plan::Team
            && let Some(subscription) = subscription.filter(|value| value.status.is_live())
            && let Some(end) = subscription.current_period_end
        {
            return Self::live(queries, organization, subscription, end, at);
        }
        Self::calendar_month(plan, at)
    }

    fn live(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        subscription: &BillingSubscription,
        end: DateTime<Utc>,
        at: DateTime<Utc>,
    ) -> Result<Self> {
        if at >= end {
            return if subscription.cancel_at_period_end {
                Self::calendar_month(Plan::Free, at)
            } else {
                Self::projected(end, at)
            };
        }
        let start = subscription
            .current_period_start
            .filter(|start| *start < end);
        if let Some(start) = start.filter(|start| *start <= at) {
            return Ok(Self::stripe(start, end));
        }
        if let Some(saved) = queries
            .agent_stripe_period_at(organization, at)
            .context("find Stripe pool period for agent usage")?
        {
            return Ok(Self {
                plan: Plan::Team,
                start: saved.start,
                end: saved.end.min(start.unwrap_or(end)),
                source: PeriodSource::SavedStripe(saved),
            });
        }
        if let Some(start) = start {
            let calendar = Self::calendar_month(Plan::Team, at)?;
            return Ok(Self {
                end: calendar.end.min(start),
                ..calendar
            });
        }
        Self::missing_start(end, at)
    }

    fn projected(anchor: DateTime<Utc>, at: DateTime<Utc>) -> Result<Self> {
        let months = (at.year() - anchor.year()) * 12 + at.month0() as i32 - anchor.month0() as i32;
        let months = u32::try_from(months).context("count months since the Stripe period end")?;
        let candidate = add_months(anchor, months)?;
        let offset = months - u32::from(candidate > at);
        Ok(Self::stripe(
            add_months(anchor, offset)?,
            add_months(anchor, offset + 1)?,
        ))
    }

    fn stripe(start: DateTime<Utc>, end: DateTime<Utc>) -> Self {
        Self {
            plan: Plan::Team,
            start,
            end,
            source: PeriodSource::Stripe,
        }
    }

    fn missing_start(end: DateTime<Utc>, at: DateTime<Utc>) -> Result<Self> {
        let start = end
            .checked_sub_months(Months::new(1))
            .ok_or_else(|| Error::internal(UnrepresentablePeriod))?
            .min(at);
        Ok(Self {
            plan: Plan::Team,
            start,
            end,
            source: PeriodSource::MissingStart,
        })
    }

    fn calendar_month(plan: Plan, at: DateTime<Utc>) -> Result<Self> {
        let start = at
            .date_naive()
            .with_day(1)
            .and_then(|date| date.and_hms_opt(0, 0, 0))
            .ok_or_else(|| Error::internal(UnrepresentablePeriod))?
            .and_utc();
        Ok(Self {
            plan,
            start,
            end: add_months(start, 1)?,
            source: PeriodSource::Calendar,
        })
    }
}

fn add_months(start: DateTime<Utc>, months: u32) -> Result<DateTime<Utc>> {
    start
        .checked_add_months(Months::new(months))
        .ok_or_else(|| Error::internal(UnrepresentablePeriod))
}

#[derive(Debug, Error)]
#[error("[mkc-billing/agent_usage] usage time has no representable pool period")]
struct UnrepresentablePeriod;

/// Read the pool for this period and save the current amounts when requested.
pub(super) fn pool_period(
    queries: &mut dyn Queries,
    organization: OrganizationId,
    window: &Period,
    persist: bool,
) -> Result<AgentPoolPeriod> {
    let stripe_period = window.source.is_stripe();
    let existing = match window.source {
        PeriodSource::SavedStripe(saved) => Some(saved),
        PeriodSource::MissingStart => None,
        _ if !persist => None,
        _ => queries
            .agent_pool_period(organization, window.start)
            .context("read stored agent pool period")?,
    };
    let matching = existing.filter(|stored| stored.stripe_period == stripe_period);
    let (included_seconds, included_nanocents, reported_cents) = match window.plan {
        Plan::Free => (i64::from(CATALOGUE.agent_pools.free_minutes) * 60, 0, 0),
        Plan::Team => {
            let (seconds, credits) = team_included(queries, organization)?;
            (
                seconds,
                credits,
                matching.map_or(0, |stored| stored.reported_cents),
            )
        }
    };
    let period = AgentPoolPeriod {
        start: window.start,
        end: window.end,
        stripe_period,
        included_seconds,
        included_nanocents,
        reported_cents,
    };
    let can_save = persist
        && matches!(window.source, PeriodSource::Calendar | PeriodSource::Stripe)
        && (stripe_period || existing.is_none_or(|stored| !stored.stripe_period));
    if can_save
        && matching.is_none_or(|stored| {
            window.plan == Plan::Team
                && (stored.end != period.end
                    || stored.included_seconds != period.included_seconds
                    || stored.included_nanocents != period.included_nanocents)
        })
    {
        queries
            .save_agent_pool_period(organization, &period)
            .context("save agent pool period")?;
    }
    Ok(period)
}

/// The sandbox seconds and the model credits in nanocents that a Team pool
/// includes for the workspace's Editor seats of now.
pub(super) fn team_included(
    queries: &mut dyn Queries,
    organization: OrganizationId,
) -> Result<(i64, i64)> {
    let counts = queries
        .seat_counts(organization)
        .context("count agent pool editors")?;
    let seconds = counts
        .editors
        .saturating_mul(i64::from(CATALOGUE.agent_pools.team_minutes_per_editor) * 60);
    let credits = counts.editors.saturating_mul(
        i64::from(CATALOGUE.agent_pools.team_credits_per_editor_cents) * NANOCENTS_PER_CENT,
    );
    Ok((seconds, credits))
}
