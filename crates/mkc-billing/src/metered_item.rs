//! Subscription metered-line identity and resolution.

use mkc_billing_interface::objects::SubscriptionItem;
use mkc_domain::billing::CATALOGUE;
use mkc_store_interface::billing_subscription::BillingOverageItem;

use super::VerifiedOveragePrice;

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

/// Select the one subscription line that can represent agent overage.
pub(crate) fn resolve_metered_item<'a>(
    items: &'a [SubscriptionItem],
    verified: Option<&VerifiedOveragePrice>,
    stored: Option<&BillingOverageItem>,
) -> Option<&'a SubscriptionItem> {
    let metered = items
        .iter()
        .filter(|item| is_metered_item(item))
        .collect::<Vec<_>>();
    if let Some(stored) = stored
        && verified.is_none()
        && let Some(item) = metered.iter().find(|item| item.id == stored.id)
    {
        return Some(item);
    }
    let Some(verified) = verified else {
        return match metered.as_slice() {
            [] => None,
            [item] => Some(item),
            many => {
                log_duplicate_items(many, "agent overage metered lines are ambiguous");
                None
            }
        };
    };
    let on_meter = metered
        .iter()
        .filter(|item| {
            metered_item_identity(item).meter_id.as_deref() == Some(verified.meter_id.as_str())
        })
        .copied()
        .collect::<Vec<_>>();
    if on_meter.len() > 1 {
        log_duplicate_items(
            &on_meter,
            "agent overage has duplicate lines on the verified meter",
        );
        warn_other_meter_lines(&metered, &verified.meter_id);
        return None;
    }
    if let [item] = on_meter.as_slice() {
        warn_other_meter_lines(&metered, &verified.meter_id);
        if item.price.id == verified.price_id {
            return Some(item);
        }
        tracing::warn!(
            item_id = %item.id,
            meter_id = ?metered_item_identity(item).meter_id,
            "using one stale agent overage line for reconciliation"
        );
        return Some(item);
    }
    if let [item] = metered.as_slice() {
        tracing::warn!(
            item_id = %item.id,
            meter_id = ?metered_item_identity(item).meter_id,
            "using one stale agent overage line for reconciliation"
        );
        return Some(item);
    }
    warn_other_meter_lines(&metered, &verified.meter_id);
    None
}

fn warn_other_meter_lines(items: &[&SubscriptionItem], verified_meter: &str) {
    for item in items
        .iter()
        .filter(|item| metered_item_identity(item).meter_id.as_deref() != Some(verified_meter))
    {
        tracing::warn!(
            item_id = %item.id,
            meter_id = ?metered_item_identity(item).meter_id,
            "ignoring agent overage line on another meter"
        );
    }
}

fn log_duplicate_items(items: &[&SubscriptionItem], message: &'static str) {
    let names = items
        .iter()
        .map(|item| format!("{}:{}", item.id, item.price.id))
        .collect::<Vec<_>>();
    tracing::error!(items = ?names, message);
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use serde_json::json;

    const METER: &str = "mtr_agent_overage";
    const OTHER_METER: &str = "mtr_other";

    fn item(id: &str, price: &str, meter: Option<&str>) -> SubscriptionItem {
        serde_json::from_value(json!({
            "id": id,
            "price": {
                "id": price,
                "lookup_key": null,
                "recurring": {
                    "interval": "month",
                    "usage_type": "metered",
                    "meter": meter
                },
                "metadata": {}
            },
            "quantity": null,
            "current_period_end": 100
        }))
        .unwrap()
    }

    fn verified() -> VerifiedOveragePrice {
        VerifiedOveragePrice {
            price_id: "price_current".into(),
            meter_id: METER.into(),
        }
    }

    #[test]
    fn resolver_prefers_the_verified_price_and_meter() {
        let stale = item("si_stale", "price_old", Some(OTHER_METER));
        let current = item("si_current", "price_current", Some(METER));
        assert_eq!(
            resolve_metered_item(&[stale, current], Some(&verified()), None)
                .map(|item| item.id.as_str()),
            Some("si_current")
        );
    }

    #[test]
    fn resolver_uses_the_only_line_on_the_verified_meter() {
        let current = item("si_current", "price_old", Some(METER));
        let stale = item("si_stale", "price_old", Some(OTHER_METER));
        assert_eq!(
            resolve_metered_item(&[current, stale], Some(&verified()), None)
                .map(|item| item.id.as_str()),
            Some("si_current")
        );
    }

    #[test]
    fn resolver_keeps_one_stale_line_for_a_move() {
        let stale = item("si_stale", "price_old", Some(OTHER_METER));
        assert_eq!(
            resolve_metered_item(&[stale], Some(&verified()), None).map(|item| item.id.as_str()),
            Some("si_stale")
        );
    }

    #[test]
    fn resolver_rejects_duplicate_lines_on_the_verified_meter() {
        let first = item("si_first", "price_old", Some(METER));
        let second = item("si_second", "price_current", Some(METER));
        assert!(resolve_metered_item(&[first, second], Some(&verified()), None).is_none());
    }

    #[test]
    fn resolver_ignores_multiple_lines_on_other_meters() {
        let first = item("si_first", "price_old", Some(OTHER_METER));
        let second = item("si_second", "price_older", Some("mtr_older"));
        assert!(resolve_metered_item(&[first, second], Some(&verified()), None).is_none());
    }

    #[test]
    fn resolver_without_verification_keeps_the_stored_line_or_only_line() {
        let stored = item("si_stored", "price_old", Some(OTHER_METER));
        let other = item("si_other", "price_other", Some("mtr_other_2"));
        let binding = BillingOverageItem {
            id: "si_stored".into(),
            price_id: Some("price_old".into()),
            meter_id: Some(OTHER_METER.into()),
            move_after: None,
        };
        assert_eq!(
            resolve_metered_item(&[stored.clone(), other], None, Some(&binding))
                .map(|item| item.id.as_str()),
            Some("si_stored")
        );
        assert_eq!(
            resolve_metered_item(&[stored], None, None).map(|item| item.id.as_str()),
            Some("si_stored")
        );
    }
}
