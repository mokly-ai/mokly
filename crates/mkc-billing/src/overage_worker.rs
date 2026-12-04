//! Deliver persisted whole-cent agent overage to Stripe.

use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::Runtime;
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProvider;
use mkc_domain::billing::CATALOGUE;
use mkc_store_interface::agent_overage_delivery::{
    ClaimedOverageReport, OverageDeliveryFailure, OverageDeliveryOutcome,
};
use mkc_store_interface::billing_state::BillingFailure;
use mkc_store_interface::store::{Callback, Store};

use crate::error::{ErrorResultExt, Result};
use crate::retry::{ATTEMPT_LIMIT, billing_due_at, billing_provider_retry};
use crate::worker::worker::BillingDeliveryWorker;

const CLAIM_DURATION: Duration = Duration::minutes(5);
const EVENT_AGE: Duration = Duration::days(35);
const IDEMPOTENCY_WINDOW: Duration = Duration::hours(24);

/// One worker for the verified overage meter's durable report queue.
pub struct DatabaseOverageWorker {
    /// Durable report queue.
    pub store: Arc<dyn Store>,
    /// Clock and identifiers supplied by the application.
    pub runtime: Arc<dyn Runtime>,
    /// Billing provider with a verified overage meter.
    pub provider: Arc<dyn BillingProvider>,
}

impl BillingDeliveryWorker for DatabaseOverageWorker {
    fn run_once(&self) -> Result<bool> {
        let now = self.runtime.now();
        let claim = self.runtime.id();
        let mut report = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                report =
                    queries.claim_agent_overage(now, claim, now + CLAIM_DURATION, ATTEMPT_LIMIT)?;
                Ok(())
            }))
            .context("claim an agent overage report")?;
        let Some(report) = report else {
            return Ok(false);
        };
        let outcome = self.deliver(&report);
        let mut saved = false;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                saved = queries.finish_agent_overage(report.id, claim, &outcome)?;
                Ok(())
            }))
            .context("record agent overage delivery outcome")?;
        if saved && let OverageDeliveryOutcome::Failed(_, failure) = outcome {
            tracing::error!(report_id = %report.id, failure = failure.as_str(), "agent overage report delivery ended");
        }
        Ok(true)
    }
}

impl DatabaseOverageWorker {
    fn deliver(&self, report: &ClaimedOverageReport) -> OverageDeliveryOutcome {
        let now = self.runtime.now();
        let deadline = report.first_attempt_at + IDEMPOTENCY_WINDOW;
        if report.occurred_at < now - EVENT_AGE {
            return OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::ExpiredTimestamp);
        }
        if deadline <= now {
            return OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::ExpiredIdentifier);
        }
        if report.previous_attempts >= ATTEMPT_LIMIT {
            return OverageDeliveryOutcome::Failed(
                now,
                OverageDeliveryFailure::Provider(BillingFailure::Internal),
            );
        }
        let Some(customer_id) = &report.customer_id else {
            return OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::MissingCustomer);
        };
        let outcome = self.provider.report_meter_event(&ReportMeterEvent {
            event_name: CATALOGUE.overage.meter_event_name.to_owned(),
            customer_id: customer_id.clone(),
            cents: report.cents,
            identifier: report.id.to_string(),
            timestamp: report.occurred_at.timestamp(),
        });
        let now = self.runtime.now();
        match outcome {
            Ok(()) => OverageDeliveryOutcome::Sent(now),
            Err(error) => {
                let policy = billing_provider_retry(&error);
                let attempts = report.previous_attempts + 1;
                if policy.terminal || attempts >= ATTEMPT_LIMIT {
                    return OverageDeliveryOutcome::Failed(
                        now,
                        OverageDeliveryFailure::Provider(policy.category),
                    );
                }
                schedule_report(
                    now,
                    attempts,
                    policy.retry_after,
                    policy.category,
                    deadline,
                    report.occurred_at,
                )
            }
        }
    }
}

fn schedule_report(
    now: DateTime<Utc>,
    attempts: i32,
    provider_delay: u64,
    failure: BillingFailure,
    idempotency_deadline: DateTime<Utc>,
    occurred_at: DateTime<Utc>,
) -> OverageDeliveryOutcome {
    let due = billing_due_at(now, attempts, provider_delay);
    if due >= idempotency_deadline {
        OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::ExpiredIdentifier)
    } else if occurred_at < due - EVENT_AGE {
        OverageDeliveryOutcome::Failed(now, OverageDeliveryFailure::ExpiredTimestamp)
    } else {
        OverageDeliveryOutcome::Retry(due, failure)
    }
}
