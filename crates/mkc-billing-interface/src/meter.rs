//! Stripe billing meters and the event submission contract.

use serde::Deserialize;

/// Provider spelling of the aggregation that adds whole-cent events.
pub const SUM: &str = "sum";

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
