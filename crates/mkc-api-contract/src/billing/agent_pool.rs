//! Agent pool response and the owner's overage limit input.

use std::ops::Not;

use chrono::{DateTime, Utc};
use mkc_domain::values::Plan;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Included agent use and overage of the current pool period.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentPool {
    pub plan: Plan,
    #[schema(format = DateTime)]
    pub period_start: DateTime<Utc>,
    #[schema(format = DateTime)]
    pub resets_at: DateTime<Utc>,
    #[schema(minimum = 0)]
    pub seconds_included: i64,
    #[schema(minimum = 0)]
    pub seconds_used: i64,
    #[schema(minimum = 0)]
    pub minutes_included: i64,
    #[schema(minimum = 0)]
    pub minutes_used: i64,
    #[schema(required, minimum = 0)]
    pub credits_included_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    pub credits_used_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    pub credits_left_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    pub overage_spent_cents: Option<i64>,
    #[schema(required, minimum = 0)]
    pub overage_limit_cents: Option<i64>,
    /// Whether the exact overage reached a limit above zero, which
    /// `overageSpentCents` cannot tell, because it is rounded up. The reply
    /// leaves it out until then.
    #[serde(skip_serializing_if = "Not::not")]
    pub overage_limit_reached: bool,
    /// Why the period accepts no overage, so that the overage limit does not
    /// apply. The reply leaves it out while the period accepts overage.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub overage_unavailable: Option<OverageUnavailableView>,
    /// Overage price per session minute in thousandths of a USD cent, null on Free.
    #[schema(required, minimum = 0)]
    pub overage_minute_millicents: Option<i64>,
    pub minutes_spent: bool,
    pub credits_low: bool,
    pub credits_spent: bool,
}

/// Why the period of an agent pool accepts no overage. The pool names the
/// first cause that holds, in the order of these values.
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = OverageUnavailable)]
pub enum OverageUnavailableView {
    /// An owner started to delete the workspace, which stopped its overage.
    DeletionStarted,
    /// The pool does not follow a billing period of a live subscription.
    NoBillingPeriod,
    /// The overage price has not passed its check.
    PriceUnverified,
    /// The subscription is in its trial, or its trial end is still ahead.
    Trial,
    /// The subscription has no confirmed metered item on the verified overage
    /// price and its meter.
    MeteredItemUnconfirmed,
}

/// The new limit in whole US dollars.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetAgentOverageLimit {
    #[schema(minimum = 0, maximum = 2_147_483_647)]
    pub limit_usd: i32,
}
