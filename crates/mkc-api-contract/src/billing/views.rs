//! Billing response models aligned with the OpenAPI schema.

use chrono::{DateTime, Utc};
use mkc_domain::values::{Plan, SeatKind};
use serde::Serialize;
use utoipa::ToSchema;

use super::agent_pool::AgentPool;

/// The workspace's plan, seat usage and subscription facts, as
/// docs/protocol/cloud/billing.md defines them. Amounts are the verified unit amounts of the
/// catalogue-resolved prices in USD cents; the client computes the monthly total from
/// counts and amounts and never types a price.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Billing {
    pub plan: Plan,
    /// Exactly one entry per seat kind, editor then collaborator.
    #[schema(value_type = BTreeSet<SeatUsage>, min_items = 2, max_items = 2)]
    pub seats: Vec<SeatUsage>,
    #[schema(required)]
    pub subscription: Option<Subscription>,
    pub agent_pool: AgentPool,
    /// Whether the caller may start Checkout, open the Portal, or set the overage limit.
    pub manageable: bool,
    /// As defined in the billing protocol: both prices verified and no live subscription.
    pub checkout_available: bool,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SeatUsage {
    pub kind: SeatKind,
    #[schema(minimum = 0)]
    pub in_use: i64,
    /// Monthly price per seat in USD cents, null while the price is unverified.
    #[schema(required, minimum = 0)]
    pub unit_amount_cents: Option<u32>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Subscription {
    #[schema(inline)]
    pub status: Status,
    #[schema(required, format = DateTime)]
    pub trial_end: Option<DateTime<Utc>>,
    /// The subscription items' shared billing period end; the pinned Stripe API version
    /// carries the period on items.
    #[schema(required, format = DateTime)]
    pub current_period_end: Option<DateTime<Utc>>,
    /// When Stripe ends the subscription; null while no end is scheduled. It equals the
    /// period end for a cancellation in the Customer Portal.
    #[schema(required, format = DateTime)]
    pub ends_at: Option<DateTime<Utc>>,
    /// When the latest failed invoice was observed; null after a paid invoice clears the
    /// failure.
    #[schema(required, format = DateTime)]
    pub payment_failed_at: Option<DateTime<Utc>>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Trialing,
    Active,
    PastDue,
    Canceled,
    Unpaid,
    Incomplete,
    IncompleteExpired,
    Paused,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = CheckoutSession)]
pub struct HostedSession {
    /// Stripe-hosted Checkout page; the browser navigates there.
    #[schema(format = "uri")]
    pub url: String,
}
