//! Transactional snapshots and display values for the usage pools.

use chrono::{DateTime, Utc};
use mkc_domain::billing::CATALOGUE;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_usage::{AgentPoolPeriod, AgentUsageTotals};
use mkc_store_interface::store::Queries;

use crate::error::{Error, ErrorResultExt, Result};
use crate::overage_price::VerifiedOveragePrice;

use super::period::{Period, pool_period};
use super::pricing::NANOCENTS_PER_CENT;

/// The state that controls whether a Team pool can pay for model use.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TeamCreditState {
    /// Included credits remain.
    Pool,
    /// Included credits are used up and billable overage room remains.
    Overage,
    /// Included credits and billable overage room are used up.
    Spent,
}

/// Agent use, included amounts, the overage price, and remaining room for one workspace period.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentPool {
    /// Plan that supplies the active pool.
    pub plan: Plan,
    /// Inclusive start of the period in UTC.
    pub period_start: DateTime<Utc>,
    /// Exclusive end of the period in UTC.
    pub resets_at: DateTime<Utc>,
    /// Included seconds of sandbox time.
    pub seconds_included: i64,
    /// Sandbox seconds used against the active pool.
    pub seconds_used: i64,
    /// Included whole minutes of sandbox time.
    pub minutes_included: i64,
    /// Whole minutes used against the active pool.
    pub minutes_used: i64,
    /// Included model credits in cents on Team.
    pub credits_included_cents: Option<i64>,
    /// Model credits used from the Team pool, rounded up to cents.
    pub credits_used_cents: Option<i64>,
    /// Model credits left in the Team pool, rounded down to cents.
    pub credits_left_cents: Option<i64>,
    /// Overage billed on Team, rounded up to cents for display.
    pub overage_spent_cents: Option<i64>,
    /// Owner's billable overage limit on Team in cents.
    pub overage_limit_cents: Option<i64>,
    /// Catalogue price of one sandbox minute past the pool on Team in millicents.
    pub overage_minute_millicents: Option<i64>,
    /// Whether the workspace has neither included sandbox time nor billable overage room.
    pub minutes_spent: bool,
    /// Whether at most a tenth of the Team credits remain.
    pub credits_low: bool,
    /// Whether both the Team credits and billable overage room are gone.
    pub credits_spent: bool,
    /// The exact credit state of a Team pool, absent on Free.
    pub team_credit_state: Option<TeamCreditState>,
}

pub(crate) struct PoolSnapshot {
    pub(super) period: AgentPoolPeriod,
    pub(super) totals: AgentUsageTotals,
    pub(crate) plan: Plan,
    pub(super) limit_cents: i64,
    pub(super) accepts_overage: bool,
    /// The pool's credits that a hold counted, which its answer keeps after
    /// a removed Editor seat; zero outside the charge of a held answer.
    pub(super) held_included_nanocents: i64,
}

impl PoolSnapshot {
    pub(crate) fn read(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
        overage: Option<&VerifiedOveragePrice>,
    ) -> Result<Self> {
        Self::load(queries, organization, at, overage, false)
    }

    pub(crate) fn for_update(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
        overage: Option<&VerifiedOveragePrice>,
    ) -> Result<Self> {
        Self::load(queries, organization, at, overage, true)
    }

    fn load(
        queries: &mut dyn Queries,
        organization: OrganizationId,
        at: DateTime<Utc>,
        overage: Option<&VerifiedOveragePrice>,
        persist: bool,
    ) -> Result<Self> {
        let settings = if persist {
            queries.lock_agent_billing(organization)
        } else {
            queries.agent_billing_settings(organization)
        }
        .context("read workspace agent billing settings")?
        .ok_or(Error::NotFound)?;
        let subscription = if settings.plan == Plan::Team {
            queries
                .billing_subscription(organization)
                .context("read subscription for agent pool")?
        } else {
            None
        };
        let window = Period::resolve(
            queries,
            organization,
            settings.plan,
            subscription.as_ref(),
            at,
        )?;
        let period = pool_period(queries, organization, &window, persist)?;
        let totals = queries
            .agent_usage_totals(organization, window.start, window.end)
            .context("read agent usage totals")?;
        Ok(Self {
            period,
            totals,
            plan: window.plan,
            limit_cents: i64::from(settings.overage_limit_usd) * 100,
            accepts_overage: !settings.overage_stopped
                && window.source.is_stripe()
                && overage
                    .zip(subscription.as_ref())
                    .is_some_and(|(price, binding)| price.can_bill(binding, at)),
            held_included_nanocents: 0,
        })
    }

    fn seconds_used(&self) -> i64 {
        match self.plan {
            Plan::Free => self.totals.seconds,
            Plan::Team => self.totals.pool_seconds,
        }
    }

    pub(super) fn seconds_left(&self) -> i64 {
        (self.period.included_seconds - self.seconds_used()).max(0)
    }

    pub(super) fn credits_left(&self) -> i64 {
        let included = self
            .period
            .included_nanocents
            .max(self.held_included_nanocents);
        (included - self.totals.pool_nanocents).max(0)
    }

    pub(super) fn overage_room(&self) -> i64 {
        if !self.accepts_overage {
            return 0;
        }
        let whole_cents = self.limit_cents - self.totals.overage_cents;
        let room = i128::from(whole_cents) * i128::from(NANOCENTS_PER_CENT)
            - i128::from(self.totals.overage_remainder_nanocents);
        i64::try_from(room.max(0)).unwrap_or(i64::MAX)
    }

    /// The Mokly credits that are left for a payer: the payer's trial credit
    /// on Free, whose spend `trial_spent` reads only then, and the pool's
    /// credits and overage room on Team.
    pub(crate) fn mokly_credits_left(
        &self,
        trial_spent: impl FnOnce() -> Result<i64>,
    ) -> Result<i64> {
        Ok(match self.plan {
            Plan::Free => trial_left(trial_spent()?),
            Plan::Team => self.team_credits_left(),
        })
    }

    fn team_credits_left(&self) -> i64 {
        self.credits_left().saturating_add(self.overage_room())
    }

    pub(crate) fn sandbox_available(&self) -> bool {
        self.seconds_left() > 0 || self.overage_room() > 0
    }

    pub(crate) fn view(&self) -> AgentPool {
        let team = self.plan == Plan::Team;
        let seconds_used = self.seconds_used();
        let credits_left = self.credits_left();
        let team_credit_state = team.then(|| {
            if credits_left > 0 {
                TeamCreditState::Pool
            } else if self.overage_room() > 0 {
                TeamCreditState::Overage
            } else {
                TeamCreditState::Spent
            }
        });
        AgentPool {
            plan: self.plan,
            period_start: self.period.start,
            resets_at: self.period.end,
            seconds_included: self.period.included_seconds,
            seconds_used,
            minutes_included: self.period.included_seconds / 60,
            minutes_used: seconds_used / 60,
            credits_included_cents: team
                .then_some(self.period.included_nanocents / NANOCENTS_PER_CENT),
            credits_used_cents: team.then_some(cents_rounded_up(self.totals.pool_nanocents)),
            credits_left_cents: team.then_some(credits_left / NANOCENTS_PER_CENT),
            overage_spent_cents: team.then_some(
                self.totals.overage_cents + i64::from(self.totals.overage_remainder_nanocents > 0),
            ),
            overage_limit_cents: team.then_some(self.limit_cents),
            overage_minute_millicents: team
                .then_some(i64::from(CATALOGUE.agent_pools.overage_minute_millicents)),
            minutes_spent: !self.sandbox_available(),
            credits_low: team && credits_left <= self.period.included_nanocents / 10,
            credits_spent: team_credit_state == Some(TeamCreditState::Spent),
            team_credit_state,
        }
    }
}

pub(crate) fn trial_left(spent_nanocents: i64) -> i64 {
    (i64::from(CATALOGUE.agent_pools.trial_credit_cents) * NANOCENTS_PER_CENT - spent_nanocents)
        .max(0)
}

fn cents_rounded_up(amount: i64) -> i64 {
    amount / NANOCENTS_PER_CENT + i64::from(amount % NANOCENTS_PER_CENT != 0)
}
