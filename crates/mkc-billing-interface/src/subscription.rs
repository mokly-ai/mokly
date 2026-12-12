//! Stripe subscription identity, billing mode, and lifecycle facts.

use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::Value;

use crate::objects::{ExpandableInvoice, List, SubscriptionItem, SubscriptionStatus};

/// Stripe billing behavior when an item changes during its period.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BillingMode {
    /// Older mode that requires metered price replacement to wait for renewal.
    Classic,
    /// Mode that preserves usage on the previous price during a replacement.
    Flexible,
    /// Provider mode outside this contract.
    #[serde(other)]
    Unknown,
}

/// Billing mode data on the Stripe subscription.
#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct SubscriptionBillingMode {
    /// Configured billing mode.
    #[serde(rename = "type")]
    pub mode: BillingMode,
}

/// Stripe subscription used to derive the local plan.
#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct Subscription {
    /// Stable Stripe subscription identifier.
    pub id: String,
    /// Stable Stripe customer identifier.
    pub customer: String,
    /// Provider lifecycle state.
    pub status: SubscriptionStatus,
    /// Expanded subscription items.
    pub items: List<SubscriptionItem>,
    /// Billing mode, missing on some older subscription responses.
    pub billing_mode: Option<SubscriptionBillingMode>,
    /// Whether Stripe will end the subscription after the current period.
    pub cancel_at_period_end: bool,
    /// Trial end as Unix seconds when a trial exists.
    pub trial_end: Option<i64>,
    /// Most recent invoice, expanded on canonical subscription reads.
    pub latest_invoice: Option<ExpandableInvoice>,
    /// Caller-supplied ownership metadata.
    #[serde(default)]
    pub metadata: BTreeMap<String, String>,
    /// Forward-compatible fields not yet modeled by this API version.
    #[serde(flatten)]
    pub extra: BTreeMap<String, Value>,
}
