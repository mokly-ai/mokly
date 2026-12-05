//! Subscription response construction for the recorded Stripe double.

use serde_json::{Value, json};

use super::agent_usage_support::time;
use super::stripe_double::State;
use super::stripe_fixtures;

const CUSTOMER: &str = "cus_fixture";
const PERIOD_END: i64 = 1_800_596_800;

pub(super) fn subscription_body(state: &State) -> Value {
    subscription_body_for(state, "sub_fixture")
}

pub(super) fn subscription_body_for(state: &State, subscription_id: &str) -> Value {
    let has_period = state.price_scenario.includes_overage_price();
    let period = state
        .period
        .or_else(|| has_period.then(|| (time(1).timestamp(), time(29).timestamp())));
    let mut body = stripe_fixtures::subscription(
        CUSTOMER,
        &state.status,
        state.cancel_at_period_end,
        state.workspace.as_deref(),
        &state.items,
        period.map_or(PERIOD_END, |(_, end)| end),
    );
    if let Some((start, _)) = period {
        for item in body["items"]["data"].as_array_mut().unwrap() {
            item["current_period_start"] = json!(start);
        }
    }
    body["id"] = json!(subscription_id);
    body["billing_mode"] = json!({"type": state.billing_mode});
    body["metadata"]["checkout_session_id"] = json!(state.checkout_session_id);
    if let Some(invoice) = &state.latest_invoice {
        body["latest_invoice"] = json!({
            "id": "in_fixture",
            "object": "invoice",
            "status": invoice.status,
            "attempted": invoice.attempted
        });
    }
    body
}
