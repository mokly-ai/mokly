//! Resolve the usage period from the workspace plan and subscription.

use chrono::{DateTime, Datelike, Months, Utc};
use mkc_domain::values::Plan;
use mkc_store_interface::billing_subscription::BillingSubscription;
use thiserror::Error;

use crate::error::{Error, Result};

pub(super) struct Period {
    pub(super) plan: Plan,
    pub(super) start: DateTime<Utc>,
    pub(super) end: DateTime<Utc>,
    pub(super) accepts_overage: bool,
}

impl Period {
    pub(super) fn resolve(
        plan: Plan,
        subscription: Option<BillingSubscription>,
        at: DateTime<Utc>,
    ) -> Result<Self> {
        if plan == Plan::Free {
            return Self::calendar_month(Plan::Free, at);
        }
        if let Some(subscription) = subscription.filter(|value| value.status.is_live())
            && let Some(end) = subscription.current_period_end
        {
            if subscription.cancel_at_period_end && end <= at {
                return Self::calendar_month(Plan::Free, at);
            }
            if let Some(start) = subscription.current_period_start
                && start <= at
                && at < end
            {
                return Ok(Self {
                    plan,
                    start,
                    end,
                    accepts_overage: true,
                });
            }
        }
        Self::calendar_month(plan, at)
    }

    fn calendar_month(plan: Plan, at: DateTime<Utc>) -> Result<Self> {
        let start = at
            .date_naive()
            .with_day(1)
            .and_then(|date| date.and_hms_opt(0, 0, 0))
            .ok_or_else(|| Error::internal(CalendarMonth))?
            .and_utc();
        let end = start
            .checked_add_months(Months::new(1))
            .ok_or_else(|| Error::internal(CalendarMonth))?;
        Ok(Self {
            plan,
            start,
            end,
            accepts_overage: false,
        })
    }
}

#[derive(Debug, Error)]
#[error("[mkc-billing/agent_usage] usage time has no representable calendar month")]
struct CalendarMonth;
