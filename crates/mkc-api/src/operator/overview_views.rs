//! The overview schemas of the operator reads: the totals and the daily history.
//!
//! Every value is a count of service records. The overview names no account, no
//! workspace and no publication.

use chrono::NaiveDate;
use mkc_domain::values::Plan;
use serde::Serialize;
use utoipa::ToSchema;

/// The totals counted at the read, and the stored daily history.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorOverview)]
pub(crate) struct Overview {
    pub(crate) people: PeopleCounts,
    pub(crate) workspaces: WorkspaceCounts,
    pub(crate) builds: BuildCounts,
    pub(crate) billing: BillingCounts,
    /// The newest 90 stored days, newest first. A day with no stored counts is missing.
    pub(crate) history: Vec<DailyRow>,
}

/// Accounts, their sign-ups and their activity. Each window ends at the read.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorPeopleCounts)]
pub(crate) struct PeopleCounts {
    #[schema(minimum = 0)]
    pub(crate) users: i64,
    /// Accounts created in the last 7 days.
    #[schema(minimum = 0)]
    pub(crate) sign_ups_7_days: i64,
    /// Accounts created in the last 30 days.
    #[schema(minimum = 0)]
    pub(crate) sign_ups_30_days: i64,
    /// Accounts whose last-active date falls in the last 30 days.
    #[schema(minimum = 0)]
    pub(crate) active_30_days: i64,
    /// Accounts whose last-active date falls in the last 90 days.
    #[schema(minimum = 0)]
    pub(crate) active_90_days: i64,
}

/// Workspaces on each plan, projects and ready publications.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorWorkspaceCounts)]
pub(crate) struct WorkspaceCounts {
    /// Every plan of the catalogue, in catalogue order, with its workspaces.
    pub(crate) plans: Vec<PlanCount>,
    #[schema(minimum = 0)]
    pub(crate) projects: i64,
    /// Ready publications.
    #[schema(minimum = 0)]
    pub(crate) publications: i64,
}

/// The workspaces on one plan.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorPlanCount)]
pub(crate) struct PlanCount {
    pub(crate) plan: Plan,
    #[schema(minimum = 0)]
    pub(crate) workspaces: i64,
}

/// The builds that ended in the last 30 days, by terminal state.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorBuildCounts)]
pub(crate) struct BuildCounts {
    #[schema(minimum = 0)]
    pub(crate) published: i64,
    #[schema(minimum = 0)]
    pub(crate) failed: i64,
    #[schema(minimum = 0)]
    pub(crate) timed_out: i64,
    #[schema(minimum = 0)]
    pub(crate) cancelled: i64,
    #[schema(minimum = 0)]
    pub(crate) superseded: i64,
}

/// Subscriptions, the seats they bill, and the stored publication bytes.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorBillingCounts)]
pub(crate) struct BillingCounts {
    /// Subscriptions of the workspaces on Team.
    #[schema(minimum = 0)]
    pub(crate) subscriptions: i64,
    /// The Editor seats that those subscriptions bill.
    #[schema(minimum = 0)]
    pub(crate) editor_seats: i64,
    /// The Collaborator seats that those subscriptions bill.
    #[schema(minimum = 0)]
    pub(crate) collaborator_seats: i64,
    /// The bytes of the stored publication files.
    #[schema(minimum = 0)]
    pub(crate) stored_bytes: i64,
}

/// The stored counts of one UTC day. Sign-ups and builds count that day. Every other
/// value is the total at the end of that day.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorDailyCounts)]
pub(crate) struct DailyRow {
    pub(crate) day: NaiveDate,
    #[schema(minimum = 0)]
    pub(crate) users: i64,
    #[schema(minimum = 0)]
    pub(crate) sign_ups: i64,
    /// Builds that ended that day.
    #[schema(minimum = 0)]
    pub(crate) builds: i64,
    /// Accounts whose last-active date falls in the 30 days that end with the day.
    #[schema(minimum = 0)]
    pub(crate) active_30_days: i64,
    /// Workspaces on every plan.
    #[schema(minimum = 0)]
    pub(crate) workspaces: i64,
    #[schema(minimum = 0)]
    pub(crate) projects: i64,
    /// Ready publications.
    #[schema(minimum = 0)]
    pub(crate) publications: i64,
    /// The bytes of the stored publication files.
    #[schema(minimum = 0)]
    pub(crate) stored_bytes: i64,
}
