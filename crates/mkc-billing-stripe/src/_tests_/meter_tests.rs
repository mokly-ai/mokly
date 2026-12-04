//! Whole-cent meter reports use the recorded identity and occurrence time.

use mkc_billing_interface::error::Error;
use mkc_billing_interface::http::{Method, Response};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProvider;
use serde_json::json;

use super::fixtures::{client, expected, recorded};

#[test]
fn meter_events_replay_the_same_encoded_report() {
    const IDENTIFIER: &str = "01998a00-0000-7000-8000-000000000001";
    let steps = [IDENTIFIER, IDENTIFIER, "unexpected-identifier"]
        .into_iter()
        .map(|identifier| {
            (
                expected(
                    Method::Post,
                    "/v1/billing/meter_events",
                    Some(IDENTIFIER),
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
    let event = ReportMeterEvent {
        event_name: "mokly_agent_overage".into(),
        customer_id: "cus_fixture".into(),
        cents: 7,
        identifier: IDENTIFIER.into(),
        timestamp: 1_790_000_000,
    };
    stripe.report_meter_event(&event).unwrap();
    stripe.report_meter_event(&event).unwrap();
    assert!(matches!(
        stripe.report_meter_event(&event),
        Err(Error::Internal(_))
    ));
}
