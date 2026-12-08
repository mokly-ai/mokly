//! Recorded meter and price reads name each overage term that differs, and
//! whole-cent meter reports use the recorded identity and occurrence time.

use mkc_billing_interface::catalogue::TaxBehavior;
use mkc_billing_interface::catalogue_provider::CatalogueProvider;
use mkc_billing_interface::error::Error;
use mkc_billing_interface::http::{Method, Response};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::objects::Price;
use mkc_billing_interface::provider::BillingProvider;
use mkc_billing_interface::terms::{AGENT_OVERAGE_METER_TERMS, PriceTerms, price_terms_mismatch};
use serde_json::{Value, json};

use super::fixtures::{client, expected, recorded, response};

const METER: &str = "mtr_agent_overage_fixture";
const PRICE: &str = "price_agent_overage_fixture";
const PRODUCT: &str = "prod_team_fixture";

#[test]
fn retrieved_meter_mismatch_names_each_changed_overage_term() {
    for (key, value, mismatch) in [
        ("/event_time_window", Some(Value::Null), None),
        (
            "/default_aggregation/formula",
            Some(json!("count")),
            Some("default_aggregation.formula"),
        ),
        (
            "/event_time_window",
            Some(json!("day")),
            Some("event_time_window"),
        ),
        (
            "/event_time_window",
            Some(json!("hour")),
            Some("event_time_window"),
        ),
        ("/event_time_window", None, Some("event_time_window")),
        ("/customer_mapping", None, Some("customer_mapping")),
        (
            "/customer_mapping/type",
            Some(json!("by_email")),
            Some("customer_mapping.type"),
        ),
        (
            "/customer_mapping/event_payload_key",
            Some(json!("account_id")),
            Some("customer_mapping.event_payload_key"),
        ),
        ("/value_settings", None, Some("value_settings")),
        (
            "/value_settings/event_payload_key",
            Some(json!("cents")),
            Some("value_settings.event_payload_key"),
        ),
    ] {
        let stripe = client(recorded(vec![(
            expected(
                Method::Get,
                &format!("/v1/billing/meters/{METER}"),
                None,
                Vec::new(),
            ),
            edited_response("meter", key, value.clone()),
        )]));
        let meter = stripe.retrieve_meter(METER).unwrap();
        assert_eq!(
            AGENT_OVERAGE_METER_TERMS.mismatch(&meter),
            mismatch,
            "{key} {value:?}"
        );
    }
}

#[test]
fn retrieved_price_mismatch_names_each_changed_overage_term() {
    for (key, value, known_meter, mismatch) in [
        ("/transform_quantity", Some(Value::Null), Some(METER), None),
        (
            "/product",
            Some(json!("prod_other_fixture")),
            Some(METER),
            Some("product.id"),
        ),
        (
            "/unit_amount",
            Some(json!(2)),
            Some(METER),
            Some("unit_amount"),
        ),
        (
            "/currency",
            Some(json!("eur")),
            Some(METER),
            Some("currency"),
        ),
        (
            "/recurring",
            Some(Value::Null),
            Some(METER),
            Some("recurring"),
        ),
        (
            "/recurring/interval",
            Some(json!("year")),
            Some(METER),
            Some("recurring.interval"),
        ),
        (
            "/recurring/interval_count",
            Some(json!(3)),
            Some(METER),
            Some("recurring.interval_count"),
        ),
        (
            "/recurring/usage_type",
            Some(json!("licensed")),
            Some(METER),
            Some("recurring.usage_type"),
        ),
        (
            "/recurring/meter",
            Some(json!("mtr_other_fixture")),
            Some(METER),
            Some("recurring.meter"),
        ),
        ("/recurring/meter", None, None, Some("recurring.meter")),
        (
            "/transform_quantity",
            Some(json!({"divide_by": 100, "round": "up"})),
            Some(METER),
            Some("transform_quantity"),
        ),
        (
            "/tax_behavior",
            Some(json!("inclusive")),
            Some(METER),
            Some("tax_behavior"),
        ),
    ] {
        let price = retrieved_price(PRICE, edited_response("price-metered", key, value.clone()));
        assert_eq!(
            price_terms_mismatch(&price, Some(PRODUCT), overage_terms(known_meter)),
            mismatch,
            "{key} {value:?} {known_meter:?}"
        );
    }
}

#[test]
fn no_retrieved_price_matches_an_unknown_product() {
    let price = retrieved_price(PRICE, response("price-metered"));
    assert_eq!(
        price_terms_mismatch(&price, None, overage_terms(Some(METER))),
        Some("product.id")
    );
}

#[test]
fn retrieved_licensed_price_matches_terms_with_no_meter() {
    let price = retrieved_price("price_legacy_editor_fixture", response("price-retrieved"));
    let terms = PriceTerms {
        unit_amount: 2_000,
        currency: "usd",
        interval: "month",
        interval_count: 1,
        usage_type: "licensed",
        meter: None,
        tax_behavior: TaxBehavior::Exclusive,
    };
    assert_eq!(price_terms_mismatch(&price, Some(PRODUCT), terms), None);
}

/// The agent overage price terms of a caller that knows `meter`.
fn overage_terms(meter: Option<&str>) -> PriceTerms<'_> {
    PriceTerms {
        unit_amount: 1,
        currency: "usd",
        interval: "month",
        interval_count: 1,
        usage_type: "metered",
        meter,
        tax_behavior: TaxBehavior::Exclusive,
    }
}

/// Read the price `id` through the single-price request that `recording`
/// answers.
fn retrieved_price(id: &str, recording: Response) -> Price {
    let stripe = client(recorded(vec![(
        expected(Method::Get, &format!("/v1/prices/{id}"), None, Vec::new()),
        recording,
    )]));
    stripe.retrieve_price(id).unwrap()
}

/// Read one recording whose body sets the JSON pointer `key` to `value`, or
/// removes the key when `value` is `None`.
fn edited_response(name: &str, key: &str, value: Option<Value>) -> Response {
    let mut response = response(name);
    let mut body: Value = serde_json::from_slice(&response.body).unwrap();
    let (parent, field) = key.rsplit_once('/').unwrap();
    let object = body.pointer_mut(parent).unwrap().as_object_mut().unwrap();
    if let Some(value) = value {
        object.insert(field.into(), value);
    } else {
        object.remove(field);
    }
    response.body = serde_json::to_vec(&body).unwrap();
    response
}

#[test]
fn meter_event_attempt_keys_leave_the_identifier_and_payload_stable() {
    const IDENTIFIER: &str = "01998a00-0000-7000-8000-000000000001";
    const KEYS: [&str; 3] = [
        "01998a00-0000-7000-8000-000000000001:1",
        "01998a00-0000-7000-8000-000000000001:2",
        "01998a00-0000-7000-8000-000000000001:3",
    ];
    let steps = KEYS
        .into_iter()
        .zip([IDENTIFIER, IDENTIFIER, "unexpected-identifier"])
        .map(|(key, identifier)| {
            (
                expected(
                    Method::Post,
                    "/v1/billing/meter_events",
                    Some(key),
                    vec![
                        ("event_name", "mokly_agent_overage"),
                        ("payload[stripe_customer_id]", "cus_fixture"),
                        ("payload[value]", "7"),
                        ("identifier", IDENTIFIER),
                        ("timestamp", "1790000000"),
                    ],
                ),
                Response {
                    status: 200,
                    headers: Default::default(),
                    body: serde_json::to_vec(&json!({"identifier":identifier})).unwrap(),
                },
            )
        })
        .collect();
    let stripe = client(recorded(steps));
    let mut event = ReportMeterEvent {
        event_name: "mokly_agent_overage".into(),
        customer_id: "cus_fixture".into(),
        cents: 7,
        identifier: IDENTIFIER.into(),
        idempotency_key: KEYS[0].into(),
        timestamp: 1_790_000_000,
    };
    stripe.report_meter_event(&event).unwrap();
    event.idempotency_key = KEYS[1].into();
    stripe.report_meter_event(&event).unwrap();
    event.idempotency_key = KEYS[2].into();
    assert!(matches!(
        stripe.report_meter_event(&event),
        Err(Error::Internal(_))
    ));
}
