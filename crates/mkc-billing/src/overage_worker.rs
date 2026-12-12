//! Deliver persisted whole-cent agent overage to Stripe.

use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::Runtime;
use mkc_billing_interface::error::{Error as ProviderError, RequestOutcome};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProvider;
use mkc_domain::billing::CATALOGUE;
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_overage_delivery::{
    ClaimedOverageReport, OverageDeliveryFailure, OverageDeliveryOutcome,
};
use mkc_store_interface::store::{Callback, Store};

use crate::error::{ErrorResultExt, Result};
use crate::overage_closing::{ClosingDelivery, OverageClosing};
use crate::overage_price::OverageVerification;
use crate::retry::{billing_provider_retry, retry_deadline};
use crate::worker::worker::BillingDeliveryWorker;

const CLAIM_DURATION: Duration = Duration::minutes(5);
const EVENT_AGE: Duration = Duration::days(35);
const IDENTIFIER_WINDOW: Duration = Duration::hours(24);
const FINALIZATION_MARGIN_SECONDS: u32 = 300;
const MAX_BACKOFF_SECONDS: u64 = 1_800;

/// Gate report delivery and the closing drain on shared overage verification.
pub struct VerifiedOverageWorker {
    worker: Arc<DatabaseOverageWorker>,
    verification: OverageVerification,
}

impl VerifiedOverageWorker {
    /// Create a worker that stays idle until the overage catalogue is verified.
    pub fn new(worker: Arc<DatabaseOverageWorker>, verification: OverageVerification) -> Self {
        Self {
            worker,
            verification,
        }
    }
}

impl BillingDeliveryWorker for VerifiedOverageWorker {
    fn run_once(&self) -> Result<bool> {
        if self.verification.current().is_none() {
            return Ok(false);
        }
        self.worker.run_once()
    }
}

impl OverageClosing for VerifiedOverageWorker {
    fn close_workspace(&self, organization: OrganizationId) -> Result<ClosingDelivery> {
        let delivering = self.verification.current().is_some();
        self.worker.close(organization, delivering)
    }
}

/// One worker for the verified overage meter's durable report queue.
pub struct DatabaseOverageWorker {
    /// Durable report queue.
    pub store: Arc<dyn Store>,
    /// Clock and identifiers supplied by the application.
    pub runtime: Arc<dyn Runtime>,
    /// Single-attempt provider transport with a verified overage meter.
    pub provider: Arc<dyn BillingProvider>,
    /// Stripe's configured grace before a subscription invoice finalizes.
    pub finalization_grace_seconds: u32,
}

impl BillingDeliveryWorker for DatabaseOverageWorker {
    fn run_once(&self) -> Result<bool> {
        self.attempt_due_report(None)
    }
}

impl DatabaseOverageWorker {
    /// Give each due report of a closing workspace one attempt when
    /// `delivering`, then decide from the remaining queue.
    fn close(&self, organization: OrganizationId, delivering: bool) -> Result<ClosingDelivery> {
        if delivering {
            while self.attempt_due_report(Some(organization))? {}
        }
        let now = self.runtime.now();
        let mut delivery = ClosingDelivery::Pending;
        self.store
            .read(&mut Callback(&mut |queries| {
                let queue = queries.closing_overage_queue(organization, now)?;
                delivery = ClosingDelivery::after_drain(&queue, delivering);
                Ok(())
            }))
            .context("inspect overage before canceling Stripe subscription")?;
        Ok(delivery)
    }

    fn attempt_due_report(&self, closing_workspace: Option<OrganizationId>) -> Result<bool> {
        let now = self.runtime.now();
        let claim = self.runtime.id();
        let mut report = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                report = queries.claim_agent_overage(
                    now,
                    claim,
                    now + CLAIM_DURATION,
                    closing_workspace,
                )?;
                Ok(())
            }))
            .context("claim an agent overage report")?;
        let Some(report) = report else {
            return Ok(false);
        };
        let (outcome, outcome_unknown) = self.deliver(&report);
        let mut saved = false;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                saved =
                    queries.finish_agent_overage(report.id, claim, outcome_unknown, &outcome)?;
                Ok(())
            }))
            .context("record agent overage delivery outcome")?;
        if saved && let OverageDeliveryOutcome::Failed(_, failure) = outcome {
            tracing::error!(report_id = %report.id, failure = failure.as_str(), "agent overage report delivery ended");
        }
        Ok(true)
    }

    fn deliver(&self, report: &ClaimedOverageReport) -> (OverageDeliveryOutcome, bool) {
        let now = self.runtime.now();
        let cutoff = invoice_cutoff(report.period_end, self.finalization_grace_seconds);
        if let Some(failure) = expired(report, report.first_unknown_at, cutoff, now) {
            return (OverageDeliveryOutcome::Failed(now, failure), false);
        }
        let Some(customer_id) = &report.customer_id else {
            return (
                OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::MissingCustomer),
                false,
            );
        };
        let attempt = i64::from(report.previous_attempts) + 1;
        let result = self.provider.report_meter_event(&ReportMeterEvent {
            event_name: CATALOGUE.overage.meter_event_name.to_owned(),
            customer_id: customer_id.clone(),
            cents: report.cents,
            identifier: report.id.to_string(),
            idempotency_key: format!("{}:{attempt}", report.id),
            timestamp: report.occurred_at.timestamp(),
        });
        let now = self.runtime.now();
        match result {
            Ok(()) => (OverageDeliveryOutcome::Sent(now), false),
            Err(error) => send_failure(report, &error, cutoff, now),
        }
    }
}

fn expired(
    report: &ClaimedOverageReport,
    first_unknown_at: Option<DateTime<Utc>>,
    cutoff: DateTime<Utc>,
    now: DateTime<Utc>,
) -> Option<OverageDeliveryFailure> {
    if now >= cutoff {
        Some(OverageDeliveryFailure::MissedInvoice)
    } else if report.occurred_at < now - EVENT_AGE {
        Some(OverageDeliveryFailure::ExpiredTimestamp)
    } else if first_unknown_at.is_some_and(|at| now >= at + IDENTIFIER_WINDOW) {
        Some(OverageDeliveryFailure::ExpiredIdentifier)
    } else {
        None
    }
}

fn send_failure(
    report: &ClaimedOverageReport,
    error: &ProviderError,
    cutoff: DateTime<Utc>,
    now: DateTime<Utc>,
) -> (OverageDeliveryOutcome, bool) {
    let refusal = match error {
        ProviderError::InvalidRequest { .. } => Some(OverageDeliveryFailure::InvalidRequest),
        ProviderError::Unauthorized { .. } => Some(OverageDeliveryFailure::Unauthorized),
        ProviderError::PermissionDenied { .. } => Some(OverageDeliveryFailure::PermissionDenied),
        ProviderError::NotFound { .. } => Some(OverageDeliveryFailure::NotFound),
        _ => None,
    };
    if let Some(refusal) = refusal {
        return (OverageDeliveryOutcome::Failed(now, refusal), false);
    }
    let unknown = error.request_outcome() == RequestOutcome::Unknown;
    let first_unknown = report
        .first_unknown_at
        .or_else(|| unknown.then_some(report.attempt_started_at));
    if let Some(failure) = expired(report, first_unknown, cutoff, now) {
        return (OverageDeliveryOutcome::Failed(now, failure), unknown);
    }
    let policy = billing_provider_retry(error);
    let backoff = (5_u64 << report.previous_attempts.clamp(0, 9)).min(MAX_BACKOFF_SECONDS);
    let mut due = retry_deadline(now, backoff.max(policy.retry_after))
        .min(cutoff)
        .min(report.occurred_at + EVENT_AGE + Duration::seconds(1));
    if let Some(first) = first_unknown {
        due = due.min(first + IDENTIFIER_WINDOW);
    }
    (OverageDeliveryOutcome::Retry(due, policy.category), unknown)
}

fn invoice_cutoff(period_end: DateTime<Utc>, grace_seconds: u32) -> DateTime<Utc> {
    period_end + usable_grace(grace_seconds)
}

fn usable_grace(grace_seconds: u32) -> Duration {
    Duration::seconds(i64::from(
        grace_seconds.saturating_sub(FINALIZATION_MARGIN_SECONDS),
    ))
}

/// Make safe stopped reports due again without contacting Stripe.
pub fn requeue_overage_reports(
    store: &dyn Store,
    now: DateTime<Utc>,
    finalization_grace_seconds: u32,
) -> Result<usize> {
    let mut count = 0;
    store
        .transaction(&mut Callback(&mut |queries| {
            count = queries.requeue_agent_overage(
                now,
                now - EVENT_AGE,
                now - IDENTIFIER_WINDOW,
                now - usable_grace(finalization_grace_seconds),
            )?;
            Ok(())
        }))
        .context("requeue agent overage reports")?;
    Ok(count)
}
