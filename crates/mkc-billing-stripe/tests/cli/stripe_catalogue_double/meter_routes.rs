//! Exact meter writes accepted by the loopback catalogue fixture.

use mkc_domain::billing::CATALOGUE;
use serde_json::json;

use super::StripeResponse;
use super::meter_state::METER;
use super::routes::{path_id, require_form, require_key};
use super::state::State;

pub(super) fn create_meter(
    body: &str,
    key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    let expected = CATALOGUE.overage;
    require_key(key, &format!("meter-create:{}:", expected.meter_event_name))?;
    require_form(
        body,
        &[
            ("customer_mapping[event_payload_key]", "stripe_customer_id"),
            ("customer_mapping[type]", "by_id"),
            ("default_aggregation[formula]", "sum"),
            ("display_name", expected.meter_display_name),
            ("event_name", expected.meter_event_name),
            ("value_settings[event_payload_key]", "value"),
        ],
    )?;
    Ok(StripeResponse::ok(state.add_meter(METER)))
}

pub(super) fn update_meter(
    url: &str,
    body: &str,
    key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    let id = path_id(url, "/v1/billing/meters/")?;
    require_key(key, &format!("meter-update:{id}:"))?;
    let name = CATALOGUE.overage.meter_display_name;
    require_form(body, &[("display_name", name)])?;
    let meter = state
        .meters
        .iter_mut()
        .find(|meter| meter["id"] == id)
        .ok_or_else(|| format!("unknown meter {id}"))?;
    meter["display_name"] = json!(name);
    Ok(StripeResponse::ok(meter.clone()))
}
