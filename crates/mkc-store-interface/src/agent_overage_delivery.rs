//! Claim and outcome records for the whole-cent usage outbox.

use chrono::{DateTime, Utc};
use mkc_domain::ids::OrganizationId;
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
    /// End of the Stripe period that owns the report.
    pub period_end: DateTime<Utc>,
    /// When the first attempt with an unknown result started.
    pub first_unknown_at: Option<DateTime<Utc>>,
    /// When the current claim reserved its provider attempt.
    pub attempt_started_at: DateTime<Utc>,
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
    /// Stripe rejected the request parameters or state.
    InvalidRequest,
    /// Stripe rejected the configured credential.
    Unauthorized,
    /// The credential lacks permission for the request.
    PermissionDenied,
    /// The provider resource was not found.
    NotFound,
    /// The provider no longer accepts the occurrence time.
    ExpiredTimestamp,
    /// The provider may have forgotten the event identifier by the next attempt.
    ExpiredIdentifier,
    /// The workspace has no current Stripe customer.
    MissingCustomer,
    /// The invoice for this report's period can no longer take the usage.
    MissedInvoice,
}

impl OverageDeliveryFailure {
    /// Safe value persisted for an operator.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::InvalidRequest => "invalid-request",
            Self::Unauthorized => "unauthorized",
            Self::PermissionDenied => "permission-denied",
            Self::NotFound => "not-found",
            Self::ExpiredTimestamp => "expired-timestamp",
            Self::ExpiredIdentifier => "expired-identifier",
            Self::MissingCustomer => "missing-customer",
            Self::MissedInvoice => "missed-invoice",
        }
    }
}

/// Pending reports observed before a workspace's final invoice.
pub struct ClosingOverageQueue {
    /// Reports Stripe has not confirmed.
    pub unsent: i64,
    /// Whether an attempt is still in flight.
    pub has_active_attempt: bool,
    /// Whether a report is still due within the fixed deletion cutoff.
    pub has_due_report: bool,
}

/// Leased queries for agent overage delivery.
#[unimock::unimock(api = AgentOverageDeliveryMock)]
pub trait AgentOverageDelivery {
    /// Claim a due report from the live queue or a closing workspace's drain.
    fn claim_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        lease: Uuid,
        lease_until: DateTime<Utc>,
        closing_workspace: Option<OrganizationId>,
    ) -> Result<Option<ClaimedOverageReport>>;
    /// Record the outcome only while the same claim owns the report.
    fn finish_agent_overage(
        &mut self,
        id: Uuid,
        lease: Uuid,
        outcome_unknown: bool,
        outcome: &OverageDeliveryOutcome,
    ) -> Result<bool>;
    /// Set the deletion cutoff once, under the workspace row lock.
    fn stop_agent_overage(
        &mut self,
        organization: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<()>;
    /// Read the remaining queue after the deletion drain.
    fn closing_overage_queue(
        &mut self,
        organization: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<ClosingOverageQueue>;
    /// Requeue stopped reports whose identifier, event time and invoice are still valid.
    fn requeue_agent_overage(
        &mut self,
        now: DateTime<Utc>,
        earliest_event: DateTime<Utc>,
        unknown_after: DateTime<Utc>,
        period_end_after: DateTime<Utc>,
    ) -> Result<usize>;
}
