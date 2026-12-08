//! Shared runtime verification of the Stripe overage price and meter.

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};

use mkc_billing_interface::provider::BillingProvider;

use crate::overage_price::{OverageVerification, OverageVerificationOutcome, check_overage};
use crate::prices::VerifiedPrices;

const RETRY_ALERT_ATTEMPTS: u32 = 8;

/// Background work that refreshes an unanswered overage catalogue read.
pub trait OverageVerificationWorker: Send + Sync {
    /// Run one provider read and return true when no retry remains.
    fn run_once(&self) -> bool;
    /// Return true after a verified or stable mismatch result.
    fn done(&self) -> bool;
}

/// Provider-backed verifier shared by every billing consumer in one API.
pub struct DatabaseOverageVerifier {
    provider: Arc<dyn BillingProvider>,
    seats: VerifiedPrices,
    state: OverageVerification,
    unanswered_attempts: AtomicU32,
}

impl DatabaseOverageVerifier {
    /// Build a verifier for the initial unanswered result.
    pub fn new(
        provider: Arc<dyn BillingProvider>,
        seats: VerifiedPrices,
        state: OverageVerification,
    ) -> Self {
        Self {
            provider,
            seats,
            state,
            unanswered_attempts: AtomicU32::new(0),
        }
    }
}

impl OverageVerificationWorker for DatabaseOverageVerifier {
    fn run_once(&self) -> bool {
        let outcome = check_overage(self.provider.as_ref(), &self.seats);
        match &outcome {
            OverageVerificationOutcome::Unanswered => {
                let attempts = self.unanswered_attempts.fetch_add(1, Ordering::Relaxed) + 1;
                if attempts >= RETRY_ALERT_ATTEMPTS {
                    tracing::error!(
                        outcome = "unanswered",
                        retry_exhausted = true,
                        attempts,
                        "billing overage verification failed"
                    );
                }
                self.state.set(outcome);
                false
            }
            OverageVerificationOutcome::Verified(_)
            | OverageVerificationOutcome::FieldMismatch(_) => {
                self.state.set(outcome);
                true
            }
        }
    }

    fn done(&self) -> bool {
        !self.state.unanswered()
    }
}
