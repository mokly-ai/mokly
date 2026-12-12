//! Delivery attempt classification and retry timing.

use mkc_billing_interface::error::Error as ProviderError;
use mkc_store_interface::billing_state::BillingFailure;
use mkc_store_interface::error::Error as StoreError;
use thiserror::Error;

use crate::retry::{BillingRetryPolicy, billing_provider_retry};

#[derive(Debug, Error)]
pub(super) enum AttemptError {
    #[error("[mkc-billing/worker] malformed known event")]
    Malformed,
    #[error("[mkc-billing/worker] conflicting live subscription")]
    Conflict,
    #[error("[mkc-billing/worker] provider failure: {0}")]
    Provider(ProviderError),
    #[error("[mkc-billing/worker] store failure: {0}")]
    Store(StoreError),
}

impl AttemptError {
    pub(super) fn policy(&self) -> BillingRetryPolicy {
        match self {
            Self::Malformed => BillingRetryPolicy {
                category: BillingFailure::Malformed,
                retry_after: 0,
                terminal: true,
            },
            Self::Conflict => BillingRetryPolicy {
                category: BillingFailure::Conflict,
                retry_after: 0,
                terminal: true,
            },
            Self::Provider(error) => billing_provider_retry(error),
            Self::Store(_) => BillingRetryPolicy {
                category: BillingFailure::Internal,
                retry_after: 0,
                terminal: false,
            },
        }
    }
}
