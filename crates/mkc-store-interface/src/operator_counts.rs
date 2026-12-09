//! The aggregate counts of the operator overview and the stored daily history.
//!
//! Every value is a count of service records. No row holds a user ID, an email or other
//! personal data. A window is half-open: it holds `from` and stops before `until`.

use chrono::{DateTime, NaiveDate, Utc};
use mkc_domain::values::Plan;

use crate::error::Result;
use crate::organization::SeatCounts;

/// The number of workspaces on each plan of the catalogue.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct PlanCounts {
    /// Workspaces on Free.
    pub free: i64,
    /// Workspaces on Team.
    pub team: i64,
}

impl PlanCounts {
    /// Each plan of the catalogue, in catalogue order, with its workspaces.
    pub fn each(&self) -> [(Plan, i64); 2] {
        [(Plan::Free, self.free), (Plan::Team, self.team)]
    }

    /// The workspaces on every plan.
    pub fn total(&self) -> i64 {
        self.free + self.team
    }
}

/// The totals of the records that exist at one time.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct OperatorTotals {
    /// Accounts created before the time.
    pub users: i64,
    /// Workspaces created before the time, by their current plan.
    pub workspaces: PlanCounts,
    /// Every project, because a project stores no creation time.
    pub projects: i64,
    /// Ready publications admitted before the time.
    pub publications: i64,
    /// Bytes of the blobs stored before the time.
    pub stored_bytes: i64,
    /// Subscriptions of the workspaces on Team.
    pub subscriptions: i64,
    /// The Editor and Collaborator quantities that those subscriptions bill.
    pub seats: SeatCounts,
}

/// The builds that ended in a window, by terminal state.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct BuildResults {
    /// Builds that published.
    pub published: i64,
    /// Builds that failed.
    pub failed: i64,
    /// Builds that exceeded a time budget.
    pub timed_out: i64,
    /// Builds that a member stopped.
    pub cancelled: i64,
    /// Builds that a newer head replaced.
    pub superseded: i64,
}

impl BuildResults {
    /// Every build that ended in the window.
    pub fn total(&self) -> i64 {
        self.published + self.failed + self.timed_out + self.cancelled + self.superseded
    }
}

/// The stored counts of one UTC day.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DailyCounts {
    /// The UTC day that the row counts.
    pub day: NaiveDate,
    /// Accounts at the end of the day.
    pub users: i64,
    /// Accounts created during the day.
    pub sign_ups: i64,
    /// Builds that ended during the day.
    pub builds: i64,
    /// Accounts active in the 30 days that end with the day.
    pub active_30_days: i64,
    /// Accounts active in the 90 days that end with the day.
    pub active_90_days: i64,
    /// Workspaces on each plan at the end of the day.
    pub workspaces: PlanCounts,
    /// Projects at the end of the day.
    pub projects: i64,
    /// Ready publications at the end of the day.
    pub publications: i64,
    /// Stored bytes at the end of the day.
    pub stored_bytes: i64,
    /// Subscriptions of the workspaces on Team.
    pub subscriptions: i64,
    /// The Editor and Collaborator quantities that those subscriptions bill.
    pub seats: SeatCounts,
    /// The time of the run that stored the row.
    pub counted_at: DateTime<Utc>,
}

/// Queries of the operator counts and the daily history. Each runs one statement.
#[unimock::unimock(api = OperatorCountsMock)]
pub trait OperatorCounts {
    /// Count the records that exist before `until`.
    fn operator_totals(&mut self, until: DateTime<Utc>) -> Result<OperatorTotals>;
    /// Count the accounts created in the window.
    fn operator_sign_ups(&mut self, from: DateTime<Utc>, until: DateTime<Utc>) -> Result<i64>;
    /// Count the accounts whose last-active date is on or after `since`.
    fn operator_active_accounts(&mut self, since: NaiveDate) -> Result<i64>;
    /// Count the builds that ended in the window, by terminal state.
    fn operator_build_results(
        &mut self,
        from: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<BuildResults>;
    /// Read at most `limit` stored days, newest first.
    fn operator_daily_counts(&mut self, limit: i64) -> Result<Vec<DailyCounts>>;
    /// Store the counts of a day, replacing every count that an earlier run stored for it.
    fn save_operator_daily_counts(&mut self, counts: &DailyCounts) -> Result<()>;
}
