//! Stripe billing meters and the event submission contract.

use serde::{Deserialize, Deserializer};

/// A Stripe meter's availability.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MeterStatus {
    /// The meter accepts events.
    Active,
    /// The meter is retained but inactive.
    Inactive,
    /// A provider status outside the pinned contract.
    #[serde(other)]
    Unknown,
}

/// Aggregation used for events sent to a meter.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct MeterAggregation {
    /// Provider aggregation formula.
    pub formula: String,
}

/// Stripe's customer identity mapping for meter events.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct MeterCustomerMapping {
    /// Mapping mode used by Stripe.
    #[serde(rename = "type")]
    pub mapping_type: String,
    /// Event payload key carrying the Stripe customer ID.
    pub event_payload_key: String,
}

/// Stripe's value mapping for meter events.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct MeterValueSettings {
    /// Event payload key carrying the event value.
    pub event_payload_key: String,
}

/// The Stripe fields that identify a meter and define its aggregation.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
pub struct Meter {
    /// Provider meter identifier.
    pub id: String,
    /// Event name accepted by the meter.
    pub event_name: String,
    /// Name shown to Stripe operators.
    pub display_name: String,
    /// Whether the meter accepts new events.
    pub status: MeterStatus,
    /// How Stripe combines the reported values.
    pub default_aggregation: MeterAggregation,
    /// Stripe's pre-aggregation window, such as `day` or `hour`. `None` means
    /// that the response has no `event_time_window` key, and `Some(None)`
    /// means that the key is `null`.
    #[serde(default, deserialize_with = "present_key")]
    pub event_time_window: Option<Option<String>>,
    /// Customer identity mapping used by the meter.
    #[serde(default)]
    pub customer_mapping: Option<MeterCustomerMapping>,
    /// Event value mapping used by the meter.
    #[serde(default)]
    pub value_settings: Option<MeterValueSettings>,
}

/// Wrap a present nullable key so that it stays distinct from an absent key.
fn present_key<'de, D>(deserializer: D) -> Result<Option<Option<String>>, D::Error>
where
    D: Deserializer<'de>,
{
    Option::deserialize(deserializer).map(Some)
}

/// One stable increment to the workspace's usage in the Stripe meter.
pub struct ReportMeterEvent {
    /// Event name of the verified meter.
    pub event_name: String,
    /// Provider customer to bill.
    pub customer_id: String,
    /// Whole US cents represented by the event.
    pub cents: i64,
    /// Stable meter-event identifier shared by every attempt.
    pub identifier: String,
    /// Idempotency key for this provider attempt.
    pub idempotency_key: String,
    /// Occurrence time as Unix seconds.
    pub timestamp: i64,
}
