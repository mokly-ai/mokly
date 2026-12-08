//! Meter state shared by the catalogue double's handlers and seeds.

use mkc_domain::billing::CATALOGUE;
use serde_json::{Value, json};

use super::models::catalogue_price;
use super::state::State;

pub(super) const METER: &str = "mtr_team_overage";

impl State {
    pub(super) fn seed_overage(&mut self, created: i64) {
        self.meters.clear();
        self.add_meter(METER);
        let expected = CATALOGUE.overage;
        let mut price = catalogue_price(
            0,
            "price_agent_overage",
            i64::from(expected.unit_amount_cents),
            created,
        );
        price.nickname = expected.nickname.into();
        price.lookup_key = Some(expected.lookup_key.into());
        price.usage_type = expected.usage_type.into();
        price.meter = Some(METER.into());
        price.metadata.clear();
        self.prices.push(price);
    }

    pub(super) fn meter_list(&self) -> Value {
        json!({"object": "list", "data": self.meters, "has_more": false})
    }

    pub(super) fn add_meter(&mut self, id: &str) -> Value {
        let mut meter = recorded_meter();
        meter["id"] = json!(id);
        meter["event_name"] = json!(CATALOGUE.overage.meter_event_name);
        meter["display_name"] = json!(CATALOGUE.overage.meter_display_name);
        self.meters.push(meter.clone());
        meter
    }
}

fn recorded_meter() -> Value {
    let record: Value = serde_json::from_str(include_str!("../../../fixtures/meter.json")).unwrap();
    record["body"].clone()
}
