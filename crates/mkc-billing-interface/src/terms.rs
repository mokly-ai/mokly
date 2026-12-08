//! Shared Stripe terms for the agent overage catalogue and meter events.

use crate::catalogue::TaxBehavior;
use crate::meter::Meter;
use crate::objects::Price;

/// Terms that the overage meter must use for every reported event.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MeterTerms {
    /// Aggregation formula that adds each event value.
    pub formula: &'static str,
    /// Stripe customer mapping mode.
    pub customer_mapping_type: &'static str,
    /// Event payload key carrying the Stripe customer ID.
    pub customer_payload_key: &'static str,
    /// Event payload key carrying the reported value.
    pub value_payload_key: &'static str,
}

/// Agent overage meter terms shared by creation, checks, and event sending.
pub const AGENT_OVERAGE_METER_TERMS: MeterTerms = MeterTerms {
    formula: "sum",
    customer_mapping_type: "by_id",
    customer_payload_key: "stripe_customer_id",
    value_payload_key: "value",
};

/// Recurring interval count for every Mokly catalogue price.
pub const CATALOGUE_INTERVAL_COUNT: i64 = 1;

impl MeterTerms {
    /// Return the first provider field that differs from these terms. The
    /// meter must also carry `event_time_window` as `null`, which means that
    /// its events are not pre-aggregated. An absent key or a window differs.
    pub fn mismatch(self, meter: &Meter) -> Option<&'static str> {
        if meter.default_aggregation.formula != self.formula {
            return Some("default_aggregation.formula");
        }
        if meter.event_time_window != Some(None) {
            return Some("event_time_window");
        }
        let Some(mapping) = meter.customer_mapping.as_ref() else {
            return Some("customer_mapping");
        };
        if mapping.mapping_type != self.customer_mapping_type {
            return Some("customer_mapping.type");
        }
        if mapping.event_payload_key != self.customer_payload_key {
            return Some("customer_mapping.event_payload_key");
        }
        let Some(value) = meter.value_settings.as_ref() else {
            return Some("value_settings");
        };
        if value.event_payload_key != self.value_payload_key {
            return Some("value_settings.event_payload_key");
        }
        None
    }
}

/// Immutable price terms shared by the overage price checks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PriceTerms<'a> {
    /// Expected unit amount in the currency's minor unit.
    pub unit_amount: i64,
    /// Expected lowercase currency code.
    pub currency: &'a str,
    /// Expected recurring interval.
    pub interval: &'a str,
    /// Expected number of intervals between charges.
    pub interval_count: i64,
    /// Expected recurring usage type.
    pub usage_type: &'a str,
    /// Expected meter identity, when the price is metered. `None` on metered
    /// terms means that the meter is not known yet.
    pub meter: Option<&'a str>,
    /// Expected tax treatment.
    pub tax_behavior: TaxBehavior,
}

/// Return the first price field that differs from the shared terms. No price
/// matches an unknown product, and no price matches metered terms with an
/// unknown meter.
pub fn price_terms_mismatch(
    price: &Price,
    product_id: Option<&str>,
    terms: PriceTerms<'_>,
) -> Option<&'static str> {
    if product_id.is_none_or(|product| price.product.id() != product) {
        return Some("product.id");
    }
    if terms.usage_type == "metered" && terms.meter.is_none() {
        return Some("recurring.meter");
    }
    if price.unit_amount != Some(terms.unit_amount) {
        return Some("unit_amount");
    }
    if price.currency != terms.currency {
        return Some("currency");
    }
    let Some(recurring) = price.recurring.as_ref() else {
        return Some("recurring");
    };
    if recurring.interval != terms.interval {
        return Some("recurring.interval");
    }
    if recurring.interval_count != terms.interval_count {
        return Some("recurring.interval_count");
    }
    if recurring.usage_type != terms.usage_type {
        return Some("recurring.usage_type");
    }
    if recurring.meter.as_deref() != terms.meter {
        return Some("recurring.meter");
    }
    if price.transform_quantity.is_some() {
        return Some("transform_quantity");
    }
    if price.tax_behavior != Some(terms.tax_behavior) {
        return Some("tax_behavior");
    }
    None
}
