//! Meter reads keep Stripe's pre-aggregation window, and whole-cent meter
//! reports use the recorded identity and occurrence time.

use mkc_billing_interface::error::Error;
use mkc_billing_interface::http::{Method, Response};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProvider;
use mkc_billing_interface::terms::AGENT_OVERAGE_METER_TERMS;
use serde_json::{Value, json};

use super::fixtures::{client, expected, recorded, response};

const METER: &str = "mtr_agent_overage_fixture";

#[test]
fn retrieved_meter_needs_a_present_null_event_time_window() {
    for (window, mismatch) in [
        (Some(Value::Null), None),
        (Some(json!("day")), Some("event_time_window")),
        (Some(json!("hour")), Some("event_time_window")),
        (None, Some("event_time_window")),
    ] {
        let stripe = client(recorded(vec![(
            expected(
                Method::Get,
                &format!("/v1/billing/meters/{METER}"),
                None,
                Vec::new(),
            ),
            meter_response(window.clone()),
        )]));
        let meter = stripe.retrieve_meter(METER).unwrap();
        assert_eq!(
            AGENT_OVERAGE_METER_TERMS.mismatch(&meter),
            mismatch,
            "event_time_window {window:?}"
        );
    }
}

fn meter_response(window: Option<Value>) -> Response {
    let mut response = response("meter");
    let mut body: Value = serde_json::from_slice(&response.body).unwrap();
    let meter = body.as_object_mut().unwrap();
    if let Some(window) = window {
        meter.insert("event_time_window".into(), window);
    } else {
        meter.remove("event_time_window");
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
