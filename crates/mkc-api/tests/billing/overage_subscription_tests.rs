//! Verified meter effects on Checkout, webhook reconciliation and seat writes.

use chrono::Duration;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_billing::seats::worker::SeatReconciler;
use mkc_store_interface::billing_subscription::BillingOverageItem;
use mkc_store_interface::github_state::DeliveryStatus;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::agent_usage_support::{model, time};
use super::harness::Harness;
use super::lifecycle_support::{accept, report_subscription};
use super::review_fixes_support::{
    checkout_calls, editor_update_keys, field, invite_editor, live_workspace, parse_workspace,
};
use super::stripe_double::{
    Call, EDITOR_PRICE, HISTORICAL_OVERAGE_PRICE, OVERAGE_ITEM, OVERAGE_METER, OVERAGE_PRICE,
    PriceScenario,
};

#[test]
fn flexible_checkout_and_price_replacement_require_a_confirming_read() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Verified agent overage", "evt_verifiedoverage");
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(
        field(&calls[0], "subscription_data[billing_mode][type]"),
        Some("flexible")
    );
    assert_eq!(field(&calls[0], "line_items[0][price]"), Some(EDITOR_PRICE));
    assert_eq!(field(&calls[0], "line_items[0][quantity]"), Some("1"));
    assert_eq!(
        field(&calls[0], "line_items[1][price]"),
        Some(OVERAGE_PRICE)
    );
    assert_eq!(field(&calls[0], "line_items[1][quantity]"), None);
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
    );

    app.stripe
        .replace_subscription_item_price(OVERAGE_ITEM, HISTORICAL_OVERAGE_PRICE);
    let path = format!("/v1/workspaces/{workspace}/billing");
    report_subscription(&app, "evt_historicaloverage", "active", false, &path);
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(HISTORICAL_OVERAGE_PRICE))
    );
    app.queries(&mut |queries| {
        let items = queries
            .billing_subscription_items(parse_workspace(&workspace))
            .unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].price_id, EDITOR_PRICE);
    });
    spend_model_pool_with_a_limit(&app, &workspace);
    assert!(credits_are_spent(&app, &path));

    let worker = app.verified_seat_reconciler();
    assert!(worker.run_once().unwrap());
    assert_eq!(overage_price_moves(&app).len(), 1);
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(HISTORICAL_OVERAGE_PRICE))
    );
    assert!(credits_are_spent(&app, &path));
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
    );
    assert!(!credits_are_spent(&app, &path));
    assert_eq!(overage_price_moves(&app).len(), 1);
}

#[test]
fn classic_price_replacement_waits_for_the_confirmed_renewal() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Classic overage", "evt_classiccheckout");
    let path = format!("/v1/workspaces/{workspace}/billing");
    app.stripe.set_billing_mode("classic");
    app.stripe
        .replace_subscription_item_price(OVERAGE_ITEM, HISTORICAL_OVERAGE_PRICE);
    report_subscription(&app, "evt_classicmeter", "active", false, &path);
    let worker = app.verified_seat_reconciler();
    let mut scheduled = metered_item(HISTORICAL_OVERAGE_PRICE);
    let renewal = time(29);
    scheduled.move_after = Some(renewal);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(scheduled.clone())
    );
    assert_eq!(overage_price_moves(&app).len(), 0);

    app.runtime
        .advance((renewal - app.runtime.now()).num_seconds());
    assert!(worker.run_once().unwrap());
    assert_eq!(overage_price_moves(&app).len(), 0);
    app.stripe.set_period(
        renewal.timestamp(),
        (renewal + Duration::days(28)).timestamp(),
    );
    app.runtime.advance(1);
    accept(
        &app,
        "evt_classicrenewal",
        "customer.subscription.updated",
        json!({"id":"sub_fixture","customer":"cus_fixture"}),
        DeliveryStatus::Done,
    );
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(scheduled.clone())
    );
    assert!(worker.run_once().unwrap());
    assert_eq!(overage_price_moves(&app).len(), 1);
    assert_eq!(stored_overage_item(&app, &workspace), Some(scheduled));
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
    );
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
fn incompatible_overage_price_terms_stop_overage_at_startup() {
    for scenario in [
        PriceScenario::OverageQuantityTransform,
        PriceScenario::OverageIntervalCount,
        PriceScenario::InvalidMeterWindow,
        PriceScenario::InvalidMeterPayload,
    ] {
        let Some(app) = Harness::start_with_price_scenario(scenario) else {
            continue;
        };
        let workspace = live_workspace(&app, "Incompatible agent price", "evt_incompatibleprice");
        let calls = checkout_calls(&app);
        assert_eq!(calls.len(), 1, "{scenario:?}");
        assert_eq!(
            field(&calls[0], "line_items[0][price]"),
            Some(EDITOR_PRICE),
            "{scenario:?}"
        );
        assert_eq!(
            field(&calls[0], "line_items[1][price]"),
            None,
            "{scenario:?}"
        );
        assert_eq!(stored_overage_item(&app, &workspace), None, "{scenario:?}");
    }
}

#[test]
fn seat_worker_backfills_a_live_subscription_and_adopts_after_a_lost_response() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Backfill agent overage", "evt_beforebackfill");
    let worker = app.verified_seat_reconciler();
    app.queries(&mut |queries| {
        let mut subscription = queries
            .billing_subscription(parse_workspace(&workspace))
            .unwrap()
            .unwrap();
        let item = subscription.overage_item.as_mut().unwrap();
        item.price_id = None;
        item.meter_id = None;
        queries.save_billing_subscription(&subscription).unwrap();
    });
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
    );
    assert_eq!(overage_creates(&app).len(), 0);

    app.stripe.clear_overage_item();
    report_subscription(
        &app,
        "evt_withoutmetereditem",
        "active",
        false,
        &format!("/v1/workspaces/{workspace}/billing"),
    );
    assert_eq!(stored_overage_item(&app, &workspace), None);

    app.stripe.set_subscription("canceled", false);
    assert!(worker.run_once().unwrap());
    assert_eq!(overage_creates(&app).len(), 0);
    app.stripe.set_subscription("active", false);
    app.stripe.lose_next_seat_response();
    assert!(worker.run_once().unwrap());
    assert_eq!(stored_overage_item(&app, &workspace), None);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        stored_overage_item(&app, &workspace),
        Some(metered_item(OVERAGE_PRICE))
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

    app.stripe.clear_overage_item();
    report_subscription(
        &app,
        "evt_afteroveragedeletion",
        "active",
        false,
        &format!("/v1/workspaces/{workspace}/billing"),
    );
    assert_eq!(stored_overage_item(&app, &workspace), None);
    assert!(worker.run_once().unwrap());
    let calls = overage_creates(&app);
    assert_eq!(calls.len(), 2);
    assert_eq!(calls[1].idempotency_key, calls[0].idempotency_key);
    assert_eq!(stored_overage_item(&app, &workspace), None);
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

fn stored_overage_item(app: &Harness, workspace: &str) -> Option<BillingOverageItem> {
    let mut item = None;
    app.queries(&mut |queries| {
        item = queries
            .billing_subscription(parse_workspace(workspace))
            .unwrap()
            .unwrap()
            .overage_item;
    });
    item
}

fn metered_item(price_id: &str) -> BillingOverageItem {
    BillingOverageItem {
        id: OVERAGE_ITEM.into(),
        price_id: Some(price_id.into()),
        meter_id: Some(OVERAGE_METER.into()),
        move_after: None,
    }
}

fn overage_price_moves(app: &Harness) -> Vec<Call> {
    app.stripe
        .calls()
        .into_iter()
        .filter(|call| {
            call.path == format!("/v1/subscription_items/{OVERAGE_ITEM}")
                && field(call, "price") == Some(OVERAGE_PRICE)
        })
        .collect()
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
