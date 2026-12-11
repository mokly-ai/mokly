//! The overview read: the totals at the read with windows that end at it, and the newest
//! stored days of the history.

use chrono::{DateTime, Duration, NaiveDate, Utc};
use mkc_store_interface::error::Result;
use mkc_store_interface::operator_counts::{BuildResults, DailyCounts, OperatorTotals};
use mkc_store_interface::store::Queries;

use super::overview_views::{
    BillingCounts, BuildCounts, DailyRow, Overview, PeopleCounts, PlanCount, WorkspaceCounts,
};

/// The most stored days that the overview returns.
const HISTORY_DAYS: i64 = 90;

/// The accounts whose last-active date falls in the 30 and the 90 days that end at a time.
pub(crate) struct ActiveAccounts {
    /// Accounts active in the 30 days.
    pub(crate) days_30: i64,
    /// Accounts active in the 90 days.
    pub(crate) days_90: i64,
}

/// Count the accounts active in the 30 and the 90 days that end at `end`.
pub(crate) fn active_accounts(
    queries: &mut dyn Queries,
    end: DateTime<Utc>,
) -> Result<ActiveAccounts> {
    Ok(ActiveAccounts {
        days_30: queries.operator_active_accounts(active_since(end, 30))?,
        days_90: queries.operator_active_accounts(active_since(end, 90))?,
    })
}

/// The first day of an activity window of `days` that ends at `end`: the UTC day that
/// holds the start of the window, so that each day with any part in the window counts.
fn active_since(end: DateTime<Utc>, days: i64) -> NaiveDate {
    (end - Duration::days(days)).date_naive()
}

/// The rows of the overview, read in one transaction.
pub(super) struct OverviewRecord {
    totals: OperatorTotals,
    sign_ups_7_days: i64,
    sign_ups_30_days: i64,
    active: ActiveAccounts,
    builds: BuildResults,
    history: Vec<DailyCounts>,
}

/// Count the totals at `now`, each window ending at `now`, and read the history.
pub(super) fn read(queries: &mut dyn Queries, now: DateTime<Utc>) -> Result<OverviewRecord> {
    Ok(OverviewRecord {
        totals: queries.operator_totals(now)?,
        sign_ups_7_days: queries.operator_sign_ups(now - Duration::days(7), now)?,
        sign_ups_30_days: queries.operator_sign_ups(now - Duration::days(30), now)?,
        active: active_accounts(queries, now)?,
        builds: queries.operator_build_results(now - Duration::days(30), now)?,
        history: queries.operator_daily_counts(HISTORY_DAYS)?,
    })
}

/// Map the rows of the overview to its schema.
pub(super) fn project(record: OverviewRecord) -> Overview {
    let totals = record.totals;
    Overview {
        people: PeopleCounts {
            users: totals.users,
            sign_ups_7_days: record.sign_ups_7_days,
            sign_ups_30_days: record.sign_ups_30_days,
            active_30_days: record.active.days_30,
            active_90_days: record.active.days_90,
        },
        workspaces: WorkspaceCounts {
            plans: totals
                .workspaces
                .each()
                .into_iter()
                .map(|(plan, workspaces)| PlanCount { plan, workspaces })
                .collect(),
            projects: totals.projects,
            publications: totals.publications,
        },
        builds: BuildCounts {
            published: record.builds.published,
            failed: record.builds.failed,
            timed_out: record.builds.timed_out,
            cancelled: record.builds.cancelled,
            superseded: record.builds.superseded,
        },
        billing: BillingCounts {
            subscriptions: totals.subscriptions,
            editor_seats: totals.seats.editors,
            collaborator_seats: totals.seats.collaborators,
            stored_bytes: totals.stored_bytes,
        },
        history: record.history.into_iter().map(daily_row).collect(),
    }
}

/// The history columns of one stored day.
fn daily_row(counts: DailyCounts) -> DailyRow {
    DailyRow {
        day: counts.day,
        users: counts.users,
        sign_ups: counts.sign_ups,
        builds: counts.builds,
        active_30_days: counts.active_30_days,
        workspaces: counts.workspaces.total(),
        projects: counts.projects,
        publications: counts.publications,
        stored_bytes: counts.stored_bytes,
    }
}
