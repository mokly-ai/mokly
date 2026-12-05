//! Startup verification and subscription recognition of metered agent overage.

use chrono::{DateTime, Utc};
use mkc_billing_interface::meter::{Meter, MeterStatus, SUM};
use mkc_billing_interface::objects::{Price, SubscriptionItem};
use mkc_billing_interface::provider::BillingProvider;
use mkc_domain::billing::{CATALOGUE, PRICE_SEAT_KIND_METADATA};
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::{BillingOverageItem, BillingSubscription};

use crate::prices::{VerifiedPrices, provider_tax_behavior, verified_product};

/// The Stripe price and meter identities that passed startup verification.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VerifiedOveragePrice {
    /// Provider price ID used for new subscription items.
    pub price_id: String,
    /// Provider meter ID verified on the recurring price.
    pub meter_id: String,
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
    match resolve_overage(provider, seats) {
        Ok(verified) => {
            tracing::info!(lookup_key = CATALOGUE.overage.lookup_key, price_id = %verified.price_id, "billing overage verified");
            Some(verified)
        }
        Err(field) => {
            tracing::error!(
                lookup_key = CATALOGUE.overage.lookup_key,
                field,
                "billing overage verification failed"
            );
            None
        }
    }
}

fn resolve_overage(
    provider: &dyn BillingProvider,
    seats: &VerifiedPrices,
) -> Result<VerifiedOveragePrice, &'static str> {
    let expected = CATALOGUE.overage;
    let prices = provider
        .list_prices_by_lookup_keys(&[expected.lookup_key.to_owned()])
        .map_or(Err("provider"), Ok)?;
    let [price] = prices.as_slice() else {
        return Err("lookup_key");
    };
    let meter_id = verified_meter_id(price, seats)?;
    let meter = provider
        .retrieve_meter(meter_id)
        .map_or(Err("meter.provider"), Ok)?;
    verify_meter(&meter, meter_id)?;
    Ok(VerifiedOveragePrice {
        price_id: price.id.clone(),
        meter_id: meter.id,
    })
}

fn verified_meter_id<'a>(
    price: &'a Price,
    seats: &VerifiedPrices,
) -> Result<&'a str, &'static str> {
    let expected = CATALOGUE.overage;
    let recurring = price.recurring.as_ref().ok_or("recurring")?;
    for (matches, field) in [
        (!price.id.is_empty(), "id"),
        (
            price.lookup_key.as_deref() == Some(expected.lookup_key),
            "lookup_key",
        ),
        (price.active, "active"),
        (
            price.unit_amount == Some(i64::from(expected.unit_amount_cents)),
            "unit_amount",
        ),
        (price.currency == CATALOGUE.currency, "currency"),
        (
            price.tax_behavior == Some(provider_tax_behavior(expected.tax_behavior)),
            "tax_behavior",
        ),
        (
            recurring.interval == CATALOGUE.interval,
            "recurring.interval",
        ),
        (
            recurring.usage_type == expected.usage_type,
            "recurring.usage_type",
        ),
        (
            !price.metadata.contains_key(PRICE_SEAT_KIND_METADATA),
            "metadata.mokly_seat_kind",
        ),
    ] {
        if !matches {
            return Err(field);
        }
    }
    let product = verified_product(price)?;
    if [&seats.editor, &seats.collaborator]
        .into_iter()
        .flatten()
        .any(|seat| seat.product_id != product)
    {
        return Err("product.id");
    }
    recurring
        .meter
        .as_deref()
        .filter(|id| !id.is_empty())
        .ok_or("recurring.meter")
}

fn verify_meter(meter: &Meter, id: &str) -> Result<(), &'static str> {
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
        (
            meter.default_aggregation.formula == SUM,
            "meter.default_aggregation.formula",
        ),
    ] {
        if !matches {
            return Err(field);
        }
    }
    Ok(())
}

pub(crate) fn is_metered_item(item: &SubscriptionItem) -> bool {
    item.price.lookup_key.as_deref() == Some(CATALOGUE.overage.lookup_key)
        || item.price.recurring.as_ref().is_some_and(|terms| {
            terms.usage_type == CATALOGUE.overage.usage_type && terms.meter.is_some()
        })
}

pub(crate) fn metered_item_identity(item: &SubscriptionItem) -> BillingOverageItem {
    let meter_id = item
        .price
        .recurring
        .as_ref()
        .filter(|terms| terms.usage_type == CATALOGUE.overage.usage_type)
        .and_then(|terms| terms.meter.as_ref())
        .filter(|id| !id.is_empty())
        .cloned();
    BillingOverageItem {
        id: item.id.clone(),
        price_id: (!item.price.id.is_empty()).then(|| item.price.id.clone()),
        meter_id,
        move_after: None,
    }
}
