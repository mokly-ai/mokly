//! The Mokly credit facts that a session view shows to its starter.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Current Mokly credit facts for a session's starter.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum AgentSessionCredits {
    /// The Team pool has included credits left.
    Pool {
        /// Included credits left, rounded down to whole cents.
        #[serde(rename = "leftCents")]
        #[schema(minimum = 0)]
        left_cents: i64,
        /// When the pool renews.
        #[serde(rename = "resetsAt")]
        resets_at: DateTime<Utc>,
        /// Whether a tenth or less of the included credits remain.
        low: bool,
    },
    /// The included credits are used up and billable overage room remains.
    Overage {
        /// Overage spent this period, rounded up to whole cents.
        #[serde(rename = "spentCents")]
        #[schema(minimum = 0)]
        spent_cents: i64,
        /// The workspace's overage limit in cents.
        #[serde(rename = "limitCents")]
        #[schema(minimum = 0)]
        limit_cents: i64,
    },
    /// The included credits and billable overage room are used up.
    Spent {
        /// When the pool renews.
        #[serde(rename = "resetsAt")]
        resets_at: DateTime<Utc>,
        /// Overage spent this period, rounded up to whole cents.
        #[serde(rename = "spentCents")]
        #[schema(minimum = 0)]
        spent_cents: i64,
        /// The workspace's overage limit in cents.
        #[serde(rename = "limitCents")]
        #[schema(minimum = 0)]
        limit_cents: i64,
    },
    /// The starter's personal trial on Free.
    Trial {
        /// Trial credits left, rounded down to whole cents.
        #[serde(rename = "leftCents")]
        #[schema(minimum = 0)]
        left_cents: i64,
    },
}
