//! Verified meter effects on Checkout, webhook reconciliation and seat writes.

use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_billing::seats::worker::SeatReconciler;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::agent_usage_support::model;
use super::harness::Harness;
use super::lifecycle_support::report_subscription;
use super::review_fixes_support::{
    checkout_calls, editor_update_keys, field, invite_editor, live_workspace, parse_workspace,
};
use super::stripe_double::{
    Call, EDITOR_PRICE, HISTORICAL_OVERAGE_PRICE, OVERAGE_ITEM, OVERAGE_PRICE, PriceScenario,
};

#[test]
fn verified_overage_adds_a_quantity_free_checkout_line_and_preserves_a_historical_item() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Verified agent overage", "evt_verifiedoverage");
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(field(&calls[0], "line_items[0][price]"), Some(EDITOR_PRICE));
    assert_eq!(field(&calls[0], "line_items[0][quantity]"), Some("1"));
    assert_eq!(
        field(&calls[0], "line_items[1][price]"),
        Some(OVERAGE_PRICE)
    );
    assert_eq!(field(&calls[0], "line_items[1][quantity]"), None);
    assert_eq!(
        stored_overage_item(&app, &workspace).as_deref(),
        Some(OVERAGE_ITEM)
    );

    app.stripe
        .replace_subscription_item_price(OVERAGE_ITEM, HISTORICAL_OVERAGE_PRICE);
    let path = format!("/v1/workspaces/{workspace}/billing");
    report_subscription(&app, "evt_historicaloverage", "active", false, &path);
    assert_eq!(
        stored_overage_item(&app, &workspace).as_deref(),
        Some(OVERAGE_ITEM)
    );
    app.queries(&mut |queries| {
        let items = queries
            .billing_subscription_items(parse_workspace(&workspace))
            .unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].price_id, EDITOR_PRICE);
    });
    spend_model_pool_with_a_limit(&app, &workspace);
    assert!(!credits_are_spent(&app, &path));
}

#[test]
fn invalid_meter_stops_overage_but_keeps_checkout_and_seat_writes_available() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::InvalidMeter) else {
        return;
    };
    let workspace = live_workspace(&app, "Invalid agent meter", "evt_invalidmeter");
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(field(&calls[0], "line_items[0][price]"), Some(EDITOR_PRICE));
    assert_eq!(field(&calls[0], "line_items[1][price]"), None);
    let path = format!("/v1/workspaces/{workspace}/billing");
    spend_model_pool_with_a_limit(&app, &workspace);
    assert!(credits_are_spent(&app, &path));

    invite_editor(&app, &workspace);
    assert!(app.verified_seat_reconciler().run_once().unwrap());
    assert_eq!(editor_update_keys(&app).len(), 1);
    assert_eq!(stored_overage_item(&app, &workspace), None);
    assert_eq!(overage_creates(&app).len(), 0);
}

#[test]
fn seat_worker_backfills_a_live_subscription_and_adopts_after_a_lost_response() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Backfill agent overage", "evt_beforebackfill");
    app.stripe.clear_overage_item();
    report_subscription(
        &app,
        "evt_withoutmetereditem",
        "active",
        false,
        &format!("/v1/workspaces/{workspace}/billing"),
    );
    assert_eq!(stored_overage_item(&app, &workspace), None);

    let worker = app.verified_seat_reconciler();
    app.stripe.set_subscription("canceled", false);
    assert!(worker.run_once().unwrap());
    assert_eq!(overage_creates(&app).len(), 0);
    app.stripe.set_subscription("active", false);
    app.stripe.lose_next_seat_response();
    assert!(worker.run_once().unwrap());
    assert_eq!(stored_overage_item(&app, &workspace), None);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace).as_deref(),
        Some(OVERAGE_ITEM)
    );
    assert!(worker.run_once().unwrap());

    let calls = overage_creates(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(field(&calls[0], "subscription"), Some("sub_fixture"));
    assert_eq!(field(&calls[0], "quantity"), None);
    assert_eq!(
        calls[0].idempotency_key.as_deref(),
        Some("agent-overage-item:sub_fixture:price_agent_overage_fixture")
    );
}

fn spend_model_pool_with_a_limit(app: &Harness, workspace: &str) {
    let workspace = parse_workspace(workspace);
    app.queries(&mut |queries| {
        queries.lock_agent_billing(workspace).unwrap().unwrap();
        queries.set_agent_overage_limit(workspace, 10).unwrap();
        let charge = DatabaseEntitlements::default()
            .charge_model_usage(
                queries,
                Uuid::now_v7(),
                workspace,
                app.owner.user,
                &model(800),
                app.runtime.now(),
            )
            .unwrap();
        assert_eq!(charge.pool.credits_left_cents, Some(0));
    });
}

fn credits_are_spent(app: &Harness, billing_path: &str) -> bool {
    let billing = app.json(app.request(Method::GET, billing_path).send().unwrap(), 200);
    assert_eq!(billing["agentPool"]["overageLimitCents"], json!(1_000));
    billing["agentPool"]["creditsSpent"].as_bool().unwrap()
}

fn stored_overage_item(app: &Harness, workspace: &str) -> Option<String> {
    let mut item_id = None;
    app.queries(&mut |queries| {
        item_id = queries
            .billing_subscription(parse_workspace(workspace))
            .unwrap()
            .unwrap()
            .overage_item_id;
    });
    item_id
}

fn overage_creates(app: &Harness) -> Vec<Call> {
    app.stripe
        .calls()
        .into_iter()
        .filter(|call| {
            call.path == "/v1/subscription_items" && field(call, "price") == Some(OVERAGE_PRICE)
        })
        .collect()
}
