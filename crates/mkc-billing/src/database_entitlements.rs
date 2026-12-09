//! The database-backed entitlement policy and its overage price state.

use crate::overage_price::{OverageVerification, VerifiedOveragePrice};

/// Database-backed entitlement policy with startup price verification.
pub struct DatabaseEntitlements {
    overage: Option<VerifiedOveragePrice>,
    shared_overage: Option<OverageVerification>,
}

impl DatabaseEntitlements {
    /// Construct entitlement policy from the startup verification outcome.
    pub const fn new(overage: Option<VerifiedOveragePrice>) -> Self {
        Self {
            overage,
            shared_overage: None,
        }
    }

    /// Construct entitlement policy backed by shared verification state.
    pub fn with_overage_verification(overage: OverageVerification) -> Self {
        Self {
            overage: None,
            shared_overage: Some(overage),
        }
    }

    /// The verified overage price of the shared state, else the startup one.
    pub(crate) fn current_overage(&self) -> Option<VerifiedOveragePrice> {
        self.shared_overage
            .as_ref()
            .and_then(OverageVerification::current)
            .or_else(|| self.overage.clone())
    }
}

impl Default for DatabaseEntitlements {
    fn default() -> Self {
        Self::with_overage_verification(OverageVerification::disabled())
    }
}
