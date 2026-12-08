//! Exact Stripe price-list behavior for runtime catalogue resolution.

use serde_json::json;

use super::stripe_double::{
    COLLABORATOR_PRICE, COLLABORATOR_REPLACEMENT_PRICE, EDITOR_PRICE, EDITOR_REPLACEMENT_PRICE,
    OVERAGE_METER, OVERAGE_PRICE, State,
};
use super::stripe_fixtures;
use super::stripe_routes::Recording;
use super::stripe_scenarios::PriceScenario;

const OVERAGE_KEY: &str = "mokly_team_agent_overage_usd_month";

pub(super) fn prices(form: &[(String, String)], state: &State) -> Recording {
    if form
        .iter()
        .any(|(key, value)| key == "lookup_keys[]" && value == OVERAGE_KEY)
    {
        return overage_prices(form, state.price_scenario);
    }
    assert_eq!(
        form,
        [
            ("active".into(), "true".into()),
            ("lookup_keys[]".into(), "mokly_team_editor_usd_month".into()),
            (
                "lookup_keys[]".into(),
                "mokly_team_collaborator_usd_month".into(),
            ),
            ("expand[]".into(), "data.product".into()),
            ("limit".into(), "10".into()),
        ]
    );
    let mut body = stripe_fixtures::prices_by_lookup_key();
    match state.price_scenario {
        PriceScenario::Complete
        | PriceScenario::VerifiedOverage
        | PriceScenario::RetryingOverage
        | PriceScenario::OverageQuantityTransform
        | PriceScenario::OverageIntervalCount
        | PriceScenario::InvalidMeter
        | PriceScenario::InvalidMeterWindow
        | PriceScenario::InvalidMeterPayload => {}
        PriceScenario::MissingEditor => {
            body["data"].as_array_mut().unwrap().remove(0);
        }
        PriceScenario::WrongEditorAmount => {
            body["data"][0]["unit_amount"] = json!(2_001);
        }
        PriceScenario::Replaced => {
            body["data"][0]["id"] = json!(EDITOR_REPLACEMENT_PRICE);
            body["data"][1]["id"] = json!(COLLABORATOR_REPLACEMENT_PRICE);
        }
    }
    Recording {
        status: 200,
        body,
        retry_after: None,
    }
}

fn overage_prices(form: &[(String, String)], scenario: PriceScenario) -> Recording {
    assert_eq!(
        form,
        [
            ("active".into(), "true".into()),
            ("lookup_keys[]".into(), OVERAGE_KEY.into()),
            ("expand[]".into(), "data.product".into()),
            ("limit".into(), "10".into()),
        ]
    );
    let mut body = stripe_fixtures::prices_by_lookup_key();
    let mut price = body["data"][0].clone();
    price["id"] = json!(OVERAGE_PRICE);
    price["lookup_key"] = json!(OVERAGE_KEY);
    price["nickname"] = json!("Agent overage");
    price["metadata"] = json!({});
    price["unit_amount"] = json!(1);
    price["recurring"] = metered_terms();
    if scenario == PriceScenario::OverageQuantityTransform {
        price["transform_quantity"] = json!({"divide_by": 100, "round": "up"});
    }
    if scenario == PriceScenario::OverageIntervalCount {
        price["recurring"]["interval_count"] = json!(3);
    }
    body["data"] = if scenario.includes_overage_price() {
        json!([price])
    } else {
        json!([])
    };
    Recording {
        status: 200,
        body,
        retry_after: None,
    }
}

pub(super) fn metered_terms() -> serde_json::Value {
    json!({"interval":"month", "interval_count":1, "usage_type":"metered", "meter":OVERAGE_METER})
}

pub(super) fn meter(state: &State) -> serde_json::Value {
    assert!(state.price_scenario.includes_overage_price());
    let mut meter = stripe_fixtures::body("meter");
    meter["id"] = json!(OVERAGE_METER);
    meter["display_name"] = json!("Agent overage");
    meter["event_name"] = json!("mokly_agent_overage");
    if state.price_scenario == PriceScenario::InvalidMeter {
        meter["default_aggregation"]["formula"] = json!("last");
    }
    if state.price_scenario == PriceScenario::InvalidMeterWindow {
        meter["event_time_window"] = json!("day");
    }
    if state.price_scenario == PriceScenario::InvalidMeterPayload {
        meter["customer_mapping"]["event_payload_key"] = json!("account_id");
    }
    meter
}

pub(super) fn lookup_key(price: &str) -> Option<&'static str> {
    match price {
        EDITOR_PRICE | EDITOR_REPLACEMENT_PRICE => Some("mokly_team_editor_usd_month"),
        COLLABORATOR_PRICE | COLLABORATOR_REPLACEMENT_PRICE => {
            Some("mokly_team_collaborator_usd_month")
        }
        OVERAGE_PRICE => Some(OVERAGE_KEY),
        _ => None,
    }
}
