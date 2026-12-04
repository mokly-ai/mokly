//! Claim and outcome records for the whole-cent usage outbox.

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::billing_state::BillingFailure;
use crate::error::Result;

/// One report claimed for an attempt to send its meter event.
#[derive(Debug)]
pub struct ClaimedOverageReport {
    /// UUID of the report and the meter event.
    pub id: Uuid,
    /// Stripe customer bound to the workspace, if it still has one.
    pub customer_id: Option<String>,
    /// Whole cents to send.
    pub cents: i64,
    /// Original event time.
    pub occurred_at: DateTime<Utc>,
    /// When the first claim reserved a provider attempt.
    pub first_attempt_at: DateTime<Utc>,
    /// Number of attempts that preceding claims reserved.
    pub previous_attempts: i32,
}

/// Terminal or retryable outcome of one claimed report.
pub enum OverageDeliveryOutcome {
    /// Stripe confirmed the event at this time.
    Sent(DateTime<Utc>),
    /// Retry after this deadline and retain the failure class.
    Retry(DateTime<Utc>, BillingFailure),
    /// Stop sending and retain the report with its safe failure class.
    Failed(DateTime<Utc>, OverageDeliveryFailure),
}

/// Why a report ceased delivery.
pub enum OverageDeliveryFailure {
    /// The provider refused the event or the attempt budget ended.
    Provider(BillingFailure),
    /// The provider no longer accepts the occurrence time.
    ExpiredTimestamp,
    /// The provider may have forgotten the event identifier by the next attempt.
    ExpiredIdentifier,
    /// The workspace has no current Stripe customer.
    MissingCustomer,
}

impl OverageDeliveryFailure {
    /// Safe value persisted for an operator.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Provider(category) => category.as_str(),
            Self::ExpiredTimestamp => "expired-timestamp",
            Self::ExpiredIdentifier => "expired-identifier",
            Self::MissingCustomer => "missing-customer",
        }
    }
}

/// Leased queries for agent overage delivery.
#[unimock::unimock(api = AgentOverageDeliveryMock)]
pub trait AgentOverageDelivery {
    /// Claim one due unsent report, including an exhausted claim that needs to fail.
    fn claim_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        lease: Uuid,
        lease_until: DateTime<Utc>,
        attempt_limit: i32,
    ) -> Result<Option<ClaimedOverageReport>>;
    /// Record the outcome only while the same claim owns the report.
    fn finish_agent_overage(
        &mut self,
        id: Uuid,
        lease: Uuid,
        outcome: &OverageDeliveryOutcome,
    ) -> Result<bool>;
}
