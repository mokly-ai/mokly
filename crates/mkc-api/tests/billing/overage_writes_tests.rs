//! The release value of the metered overage writes: Checkout's overage line and
//! the seat worker's add follow `MKC_BILLING_OVERAGE_WRITES`, while the startup
//! overage check still verifies the price and meter.

use mkc_store_interface::github_state::DeliveryStatus;
use reqwest::Method;
use serde_json::json;

use super::agent_usage_support::time;
use super::harness::Harness;
use super::lifecycle_support::accept;
use super::overage_subscription_tests::{metered_item, overage_creates, stored_overage_item};
use super::review_fixes_support::{checkout_calls, create_workspace, field, parse_workspace};
use super::stripe_double::{EDITOR_PRICE, OVERAGE_PRICE};
use super::stripe_scenarios::PriceScenario;

/// The first deploy writes no metered line, and the deploy that turns the
/// value on adds it to each live Team subscription that Checkout made without
/// one.
#[test]
fn metered_writes_wait_for_the_release_value() {
    let Some(app) = Harness::start_with_overage_writes(PriceScenario::VerifiedOverage, false)
    else {
        return;
    };
    let workspace = create_workspace(&app, "Metered writes");
    let organization = parse_workspace(&workspace);
    app.json(
        app.request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/billing/checkout"),
        )
        .json(&json!({}))
        .send()
        .unwrap(),
        201,
    );
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(field(&calls[0], "line_items[0][price]"), Some(EDITOR_PRICE));
    assert_eq!(field(&calls[0], "line_items[1][price]"), None);
    let mut saved_overage_price = None;
    app.queries(&mut |queries| {
        saved_overage_price = queries
            .billing_checkout_session(organization)
            .unwrap()
            .map(|request| request.overage_price_id);
    });
    assert_eq!(saved_overage_price, Some(None));
    app.runtime.advance(1);
    accept(
        &app,
        "evt_meteredwrites",
        "customer.subscription.created",
        json!({"id":"sub_fixture","customer":"cus_fixture"}),
        DeliveryStatus::Done,
    );
    assert_eq!(stored_overage_item(&app, &workspace), None);

    let startup = app.serve_one_seat_pass(false, organization, time(5));
    assert!(
        startup
            .iter()
            .any(|message| message == "billing overage verified"),
        "{startup:?}"
    );
    assert_eq!(overage_creates(&app).len(), 0);
    assert_eq!(stored_overage_item(&app, &workspace), None);

    app.serve_one_seat_pass(true, organization, time(6));
    let creates = overage_creates(&app);
    assert_eq!(creates.len(), 1);
    assert_eq!(field(&creates[0], "subscription"), Some("sub_fixture"));
    assert_eq!(field(&creates[0], "quantity"), None);
    assert_eq!(
        creates[0].idempotency_key.as_deref(),
        Some("agent-overage-item:sub_fixture:price_agent_overage_fixture")
    );
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
    );
}
