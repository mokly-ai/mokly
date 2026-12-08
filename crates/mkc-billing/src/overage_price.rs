//! Startup verification and subscription recognition of metered agent overage.

use chrono::{DateTime, Utc};
use mkc_billing_interface::error::Error as ProviderError;
use mkc_billing_interface::meter::{Meter, MeterStatus};
use mkc_billing_interface::objects::Price;
use mkc_billing_interface::provider::BillingProvider;
use mkc_billing_interface::terms::{
    AGENT_OVERAGE_METER_TERMS, CATALOGUE_INTERVAL_COUNT, PriceTerms, price_terms_mismatch,
};
use mkc_domain::billing::{CATALOGUE, PRICE_SEAT_KIND_METADATA};
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::{BillingOverageItem, BillingSubscription};
use std::sync::{Arc, RwLock};

use crate::prices::{VerifiedPrices, provider_tax_behavior, verified_product};

#[path = "metered_item.rs"]
mod metered_item;
pub(crate) use metered_item::{is_metered_item, metered_item_identity, resolve_metered_item};

/// The Stripe price and meter identities that passed startup verification.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VerifiedOveragePrice {
    /// Provider price ID used for new subscription items.
    pub price_id: String,
    /// Provider meter ID verified on the recurring price.
    pub meter_id: String,
}

/// Result of one read of the Stripe overage catalogue.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum OverageVerificationOutcome {
    /// Stripe returned the expected price and meter.
    Verified(VerifiedOveragePrice),
    /// Stripe answered with a stable catalogue mismatch.
    FieldMismatch(&'static str),
    /// The read did not answer and can be retried.
    Unanswered,
}

/// Shared overage verification state for all billing consumers in one API.
#[derive(Clone)]
pub struct OverageVerification {
    state: Arc<RwLock<OverageVerificationOutcome>>,
}

impl OverageVerification {
    /// Create a disabled state for callers without billing configuration.
    pub fn disabled() -> Self {
        Self::new(OverageVerificationOutcome::FieldMismatch("disabled"))
    }

    /// Create a stable state for a one-shot caller such as a unit test.
    pub fn from_option(value: Option<VerifiedOveragePrice>) -> Self {
        Self::new(value.map_or(
            OverageVerificationOutcome::FieldMismatch("unconfigured"),
            OverageVerificationOutcome::Verified,
        ))
    }

    /// Create state from the first catalogue read.
    pub fn new(outcome: OverageVerificationOutcome) -> Self {
        Self {
            state: Arc::new(RwLock::new(outcome)),
        }
    }

    /// Read the verified price and meter, when available.
    pub fn current(&self) -> Option<VerifiedOveragePrice> {
        match &*self.state.read().unwrap_or_else(|error| error.into_inner()) {
            OverageVerificationOutcome::Verified(value) => Some(value.clone()),
            OverageVerificationOutcome::FieldMismatch(_)
            | OverageVerificationOutcome::Unanswered => None,
        }
    }

    /// Return whether a background read should retry this state.
    pub fn unanswered(&self) -> bool {
        matches!(
            &*self.state.read().unwrap_or_else(|error| error.into_inner()),
            OverageVerificationOutcome::Unanswered
        )
    }

    /// Replace the state after a later catalogue read.
    pub fn set(&self, outcome: OverageVerificationOutcome) {
        *self
            .state
            .write()
            .unwrap_or_else(|error| error.into_inner()) = outcome;
    }
}

impl Default for OverageVerification {
    fn default() -> Self {
        Self::disabled()
    }
}

impl VerifiedOveragePrice {
    pub(crate) fn can_bill(&self, subscription: &BillingSubscription, at: DateTime<Utc>) -> bool {
        subscription.status.is_live()
            && subscription.status != SubscriptionStatus::Trialing
            && subscription.trial_end.is_none_or(|end| at >= end)
            && subscription
                .overage_item
                .as_ref()
                .is_some_and(|item| self.matches_item(item))
    }

    pub(crate) fn matches_item(&self, item: &BillingOverageItem) -> bool {
        !item.id.is_empty()
            && item.price_id.as_deref() == Some(self.price_id.as_str())
            && item.meter_id.as_deref() == Some(self.meter_id.as_str())
    }
}

/// Resolve agent overage separately from the licensed prices.
pub fn verify_overage(
    provider: &dyn BillingProvider,
    seats: &VerifiedPrices,
) -> Option<VerifiedOveragePrice> {
    match check_overage(provider, seats) {
        OverageVerificationOutcome::Verified(value) => Some(value),
        OverageVerificationOutcome::FieldMismatch(_) | OverageVerificationOutcome::Unanswered => {
            None
        }
    }
}

/// Read and classify the provider's overage price and meter.
pub fn check_overage(
    provider: &dyn BillingProvider,
    seats: &VerifiedPrices,
) -> OverageVerificationOutcome {
    match resolve_overage(provider, seats) {
        Ok(verified) => {
            tracing::info!(lookup_key = CATALOGUE.overage.lookup_key, price_id = %verified.price_id, "billing overage verified");
            OverageVerificationOutcome::Verified(verified)
        }
        Err(VerificationFailure::Unanswered) => {
            tracing::warn!(
                lookup_key = CATALOGUE.overage.lookup_key,
                outcome = "unanswered",
                "billing overage verification failed"
            );
            OverageVerificationOutcome::Unanswered
        }
        Err(VerificationFailure::Field(field)) => {
            tracing::error!(
                lookup_key = CATALOGUE.overage.lookup_key,
                outcome = "field_mismatch",
                field,
                "billing overage verification failed"
            );
            OverageVerificationOutcome::FieldMismatch(field)
        }
    }
}

enum VerificationFailure {
    Field(&'static str),
    Unanswered,
}

fn resolve_overage(
    provider: &dyn BillingProvider,
    seats: &VerifiedPrices,
) -> Result<VerifiedOveragePrice, VerificationFailure> {
    let expected = CATALOGUE.overage;
    let prices = provider
        .list_prices_by_lookup_keys(&[expected.lookup_key.to_owned()])
        .map_err(classify_provider)?;
    let [price] = prices.as_slice() else {
        return Err(VerificationFailure::Field("lookup_key"));
    };
    let meter_id = verified_meter_id(price, seats)?;
    let meter = provider
        .retrieve_meter(meter_id)
        .map_err(classify_provider)?;
    verify_meter(&meter, meter_id)?;
    Ok(VerifiedOveragePrice {
        price_id: price.id.clone(),
        meter_id: meter.id,
    })
}

fn verified_meter_id<'a>(
    price: &'a Price,
    seats: &VerifiedPrices,
) -> Result<&'a str, VerificationFailure> {
    let expected = CATALOGUE.overage;
    let recurring = price
        .recurring
        .as_ref()
        .ok_or(VerificationFailure::Field("recurring"))?;
    for (matches, field) in [
        (!price.id.is_empty(), "id"),
        (
            price.lookup_key.as_deref() == Some(expected.lookup_key),
            "lookup_key",
        ),
        (price.active, "active"),
        (
            !price.metadata.contains_key(PRICE_SEAT_KIND_METADATA),
            "metadata.mokly_seat_kind",
        ),
    ] {
        if !matches {
            return Err(VerificationFailure::Field(field));
        }
    }
    let product = verified_product(price).map_err(VerificationFailure::Field)?;
    let meter_id = recurring
        .meter
        .as_deref()
        .filter(|id| !id.is_empty())
        .ok_or(VerificationFailure::Field("recurring.meter"))?;
    if let Some(field) = price_terms_mismatch(
        price,
        Some(product),
        PriceTerms {
            unit_amount: i64::from(expected.unit_amount_cents),
            currency: CATALOGUE.currency,
            interval: CATALOGUE.interval,
            interval_count: CATALOGUE_INTERVAL_COUNT,
            usage_type: expected.usage_type,
            meter: Some(meter_id),
            tax_behavior: provider_tax_behavior(expected.tax_behavior),
        },
    ) {
        return Err(VerificationFailure::Field(field));
    }
    if [&seats.editor, &seats.collaborator]
        .into_iter()
        .flatten()
        .any(|seat| seat.product_id != product)
    {
        return Err(VerificationFailure::Field("product.id"));
    }
    Ok(meter_id)
}

fn classify_provider(error: ProviderError) -> VerificationFailure {
    match error {
        ProviderError::RateLimited { .. }
        | ProviderError::Unavailable
        | ProviderError::Internal(_) => VerificationFailure::Unanswered,
        ProviderError::InvalidRequest { .. }
        | ProviderError::Unauthorized { .. }
        | ProviderError::PermissionDenied { .. }
        | ProviderError::NotFound { .. } => VerificationFailure::Field("provider"),
    }
}

fn verify_meter(meter: &Meter, id: &str) -> Result<(), VerificationFailure> {
    for (matches, field) in [
        (meter.id == id, "meter.id"),
        (
            meter.event_name == CATALOGUE.overage.meter_event_name,
            "meter.event_name",
        ),
        (
            meter.display_name == CATALOGUE.overage.meter_display_name,
            "meter.display_name",
        ),
        (meter.status == MeterStatus::Active, "meter.status"),
    ] {
        if !matches {
            return Err(VerificationFailure::Field(field));
        }
    }
    if let Some(field) = AGENT_OVERAGE_METER_TERMS.mismatch(meter) {
        return Err(VerificationFailure::Field(field));
    }
    Ok(())
}
