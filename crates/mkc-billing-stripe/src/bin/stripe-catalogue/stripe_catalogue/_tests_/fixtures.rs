//! Compact provider DTO fixtures shared by catalogue unit tests.

use std::collections::BTreeMap;

use mkc_billing_interface::catalogue::{
    ExpandableProduct, Product, Recurring, TaxBehavior, TransformQuantity,
};
use mkc_billing_interface::catalogue_provider::RunId;
use mkc_billing_interface::meter::{
    Meter, MeterAggregation, MeterCustomerMapping, MeterStatus, MeterValueSettings,
};
use mkc_billing_interface::objects::Price;
use mkc_domain::billing::{
    CATALOGUE, Catalogue, PRICE_SEAT_KIND_METADATA, PRODUCT_LOOKUP_KEY_METADATA,
};

pub(super) fn catalogue() -> Catalogue {
    CATALOGUE
}

pub(super) fn run() -> RunId {
    RunId::new("0123456789abcdef0123456789abcdef".to_owned()).unwrap()
}

pub(super) fn product(id: &str, active: bool, created: i64) -> Product {
    Product {
        id: id.to_owned(),
        name: CATALOGUE.product.name.to_owned(),
        active,
        created,
        metadata: BTreeMap::from([(
            PRODUCT_LOOKUP_KEY_METADATA.to_owned(),
            CATALOGUE.product.lookup_key.to_owned(),
        )]),
        extra: BTreeMap::new(),
    }
}

pub(super) fn price(index: usize, id: &str) -> Price {
    let seat = &CATALOGUE.seats[index];
    Price {
        id: id.to_owned(),
        created: 1_790_380_800,
        product: ExpandableProduct::Id("prod_team".to_owned()),
        unit_amount: Some(i64::from(seat.unit_amount_cents)),
        currency: CATALOGUE.currency.to_owned(),
        recurring: Some(Recurring {
            interval: CATALOGUE.interval.to_owned(),
            usage_type: CATALOGUE.usage_type.to_owned(),
            interval_count: 1,
            meter: None,
            extra: BTreeMap::new(),
        }),
        active: true,
        lookup_key: Some(seat.lookup_key.to_owned()),
        nickname: Some(seat.nickname.to_owned()),
        tax_behavior: Some(TaxBehavior::Exclusive),
        transform_quantity: None,
        metadata: BTreeMap::from([(
            PRICE_SEAT_KIND_METADATA.to_owned(),
            seat.kind.as_str().to_owned(),
        )]),
        extra: BTreeMap::new(),
    }
}

pub(super) fn overage_meter() -> Meter {
    Meter {
        id: "mtr_team_overage".into(),
        event_name: CATALOGUE.overage.meter_event_name.into(),
        display_name: CATALOGUE.overage.meter_display_name.into(),
        status: MeterStatus::Active,
        default_aggregation: MeterAggregation {
            formula: "sum".into(),
        },
        event_time_window: Some(None),
        customer_mapping: Some(MeterCustomerMapping {
            mapping_type: "by_id".into(),
            event_payload_key: "stripe_customer_id".into(),
        }),
        value_settings: Some(MeterValueSettings {
            event_payload_key: "value".into(),
        }),
    }
}

pub(super) fn overage_price() -> Price {
    let mut price = price(0, "price_agent_overage");
    price.lookup_key = Some(CATALOGUE.overage.lookup_key.into());
    price.nickname = Some(CATALOGUE.overage.nickname.into());
    price.unit_amount = Some(1);
    price.metadata.clear();
    let recurring = price.recurring.as_mut().unwrap();
    recurring.usage_type = "metered".into();
    recurring.meter = Some("mtr_team_overage".into());
    price
}

pub(super) fn quantity_transform() -> TransformQuantity {
    TransformQuantity {
        divide_by: 100,
        round: "up".into(),
        extra: BTreeMap::new(),
    }
}
