//! Shared checked retry deadline calculation.

use chrono::{DateTime, Duration, Utc};
use mkc_billing_interface::error::Error as ProviderError;
use mkc_store_interface::billing_state::BillingFailure;

pub(crate) const ATTEMPT_LIMIT: i32 = 8;

pub(crate) struct BillingRetryPolicy {
    pub(crate) category: BillingFailure,
    pub(crate) retry_after: u64,
    pub(crate) terminal: bool,
}

pub(crate) fn billing_provider_retry(error: &ProviderError) -> BillingRetryPolicy {
    let (category, retry_after, terminal) = match error {
        ProviderError::Unavailable => (BillingFailure::Unavailable, 0, false),
        ProviderError::RateLimited { retry_after, .. } => {
            (BillingFailure::RateLimited, *retry_after, false)
        }
        ProviderError::Internal(_) => (BillingFailure::Internal, 0, false),
        ProviderError::InvalidRequest { .. }
        | ProviderError::Unauthorized { .. }
        | ProviderError::PermissionDenied { .. }
        | ProviderError::NotFound { .. } => (BillingFailure::Internal, 0, true),
    };
    BillingRetryPolicy {
        category,
        retry_after,
        terminal,
    }
}

pub(crate) fn billing_due_at(
    now: DateTime<Utc>,
    attempts: i32,
    provider_delay: u64,
) -> DateTime<Utc> {
    let exponent = (attempts - 1).clamp(0, 6);
    retry_deadline(now, (5_u64 << exponent).max(provider_delay))
}

/// Add an external delay without allowing an oversized value to panic a worker.
pub(crate) fn retry_deadline(now: DateTime<Utc>, delay_seconds: u64) -> DateTime<Utc> {
    i64::try_from(delay_seconds)
        .ok()
        .and_then(Duration::try_seconds)
        .and_then(|duration| now.checked_add_signed(duration))
        .unwrap_or(DateTime::<Utc>::MAX_UTC)
}
