//! Typed mutations of the recorded Stripe JSON fixtures.

use serde_json::{Value, json};

use super::stripe_double::Item;
use super::stripe_prices::metered_terms;

pub(super) fn subscription(
    customer: &str,
    status: &str,
    cancel_at_period_end: bool,
    workspace: Option<&str>,
    items: &[Item],
    period_end: i64,
) -> Value {
    let mut value = body("subscription");
    value["customer"] = json!(customer);
    value["status"] = json!(status);
    value["cancel_at_period_end"] = json!(cancel_at_period_end);
    value["metadata"]["organization_id"] = json!(workspace);
    value["items"]["data"] = Value::Array(
        items
            .iter()
            .map(|item| {
                let mut value = json!({
                    "object": "subscription_item",
                    "price": {"object": "price"},
                    "current_period_end": period_end
                });
                set_item_fields(&mut value, item);
                value
            })
            .collect(),
    );
    value
}

pub(super) fn item(name: &str, item: &Item) -> Value {
    let mut value = body(name);
    set_item_fields(&mut value, item);
    value
}

fn set_item_fields(value: &mut Value, item: &Item) {
    value["id"] = json!(item.id);
    value["price"]["id"] = json!(item.price);
    value["price"]["lookup_key"] = json!(item.lookup_key);
    value["price"]["metadata"] = item
        .seat_kind
        .as_ref()
        .map_or_else(|| json!({}), |kind| json!({"mokly_seat_kind": kind}));
    if let Some(quantity) = item.quantity {
        value["quantity"] = json!(quantity);
    } else {
        value.as_object_mut().unwrap().remove("quantity");
        value["price"]["recurring"] = metered_terms();
    }
}

pub(super) fn prices_by_lookup_key() -> Value {
    body("prices-by-lookup-key")
}

pub(super) fn body(name: &str) -> Value {
    let raw = match name {
        "customer" => include_str!("../../../mkc-billing-stripe/fixtures/customer.json"),
        "checkout-session" => {
            include_str!("../../../mkc-billing-stripe/fixtures/checkout-session.json")
        }
        "portal-session" => {
            include_str!("../../../mkc-billing-stripe/fixtures/portal-session.json")
        }
        "prices-by-lookup-key" => {
            include_str!("../../../mkc-billing-stripe/fixtures/prices-by-lookup-key.json")
        }
        "meter" => include_str!("../../../mkc-billing-stripe/fixtures/meter.json"),
        "subscription" => include_str!("../../../mkc-billing-stripe/fixtures/subscription.json"),
        "canceled-subscription" => {
            include_str!("../../../mkc-billing-stripe/fixtures/canceled-subscription.json")
        }
        "subscription-item-created" => {
            include_str!("../../../mkc-billing-stripe/fixtures/subscription-item-created.json")
        }
        "subscription-item-updated" => {
            include_str!("../../../mkc-billing-stripe/fixtures/subscription-item-updated.json")
        }
        "deleted-item" => {
            include_str!("../../../mkc-billing-stripe/fixtures/deleted-item.json")
        }
        "rate-limited" => {
            include_str!("../../../mkc-billing-stripe/fixtures/rate-limited.json")
        }
        "unavailable" => include_str!("../../../mkc-billing-stripe/fixtures/unavailable.json"),
        _ => panic!("unknown Stripe fixture: {name}"),
    };
    serde_json::from_str::<Value>(raw).unwrap()["body"].clone()
}
