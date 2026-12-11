//! A pending Checkout of an earlier API revision replays its original Stripe form.

use chrono::Duration;
use mkc_auth::runtime::Runtime;
use mkc_store_interface::billing_checkout::BillingCheckoutSession;
use mkc_store_interface::billing_customer::BillingCustomer;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::harness::{APP, Harness};
use super::review_fixes_support::{checkout_calls, create_workspace, parse_workspace};
use super::stripe_double::{COLLABORATOR_PRICE, EDITOR_PRICE};
use super::stripe_scenarios::PriceScenario;

#[test]
fn pending_checkout_of_the_previous_release_replays_its_original_form() {
    let Some(app) = Harness::start_with_overage_writes(PriceScenario::VerifiedOverage, true) else {
        return;
    };
    let workspace = create_workspace(&app, "Checkout before rollout");
    let organization = parse_workspace(&workspace);
    let reserved_at = app.runtime.now();
    let id = Uuid::now_v7();
    let billing_url = format!("{APP}/checkout-before-rollout/-/settings/billing");
    let reservation = BillingCheckoutSession {
        id,
        organization_id: organization,
        provider_customer_id: "cus_fixture".into(),
        editor_price_id: EDITOR_PRICE.into(),
        editor_quantity: 1,
        collaborator_price_id: COLLABORATOR_PRICE.into(),
        collaborator_quantity: 0,
        overage_price_id: None,
        trial_period_days: Some(7),
        success_url: format!("{billing_url}?checkout=success"),
        cancel_url: format!("{billing_url}?checkout=cancelled"),
        expires_at: reserved_at + Duration::hours(1),
        idempotency_key: format!("checkout:{id}"),
        provider_session_id: None,
        provider_session_url: None,
        created_at: reserved_at,
        version: 1,
    };
    app.queries(&mut |queries| {
        queries
            .save_billing_customer(&BillingCustomer {
                organization_id: organization,
                provider_customer_id: "cus_fixture".into(),
                trial_used_at: None,
                created_at: reserved_at,
                version: 1,
            })
            .unwrap();
        queries
            .reserve_billing_checkout_session(&reservation)
            .unwrap();
    });
    let id = id.to_string();
    let expires_at = reservation.expires_at.timestamp().to_string();
    app.stripe.complete_lost_checkout(
        &reservation.idempotency_key,
        &[
            ("mode", "subscription"),
            ("customer", "cus_fixture"),
            ("client_reference_id", workspace.as_str()),
            ("success_url", reservation.success_url.as_str()),
            ("cancel_url", reservation.cancel_url.as_str()),
            ("line_items[0][price]", EDITOR_PRICE),
            ("line_items[0][quantity]", "1"),
            ("subscription_data[trial_period_days]", "7"),
            ("automatic_tax[enabled]", "true"),
            ("billing_address_collection", "required"),
            ("customer_update[address]", "auto"),
            ("expires_at", expires_at.as_str()),
            ("metadata[checkout_session_id]", id.as_str()),
            ("metadata[organization_id]", workspace.as_str()),
            (
                "subscription_data[metadata][checkout_session_id]",
                id.as_str(),
            ),
            (
                "subscription_data[metadata][organization_id]",
                workspace.as_str(),
            ),
        ],
    );

    let retry = app
        .request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/billing/checkout"),
        )
        .json(&json!({}))
        .send()
        .unwrap();
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 2);
    assert_eq!(calls[1].idempotency_key, calls[0].idempotency_key);
    assert_eq!(calls[1].form, calls[0].form);
    assert_eq!(
        app.json(retry, 201)["url"],
        "https://checkout.stripe.test/c/pay/cs_test_fixture"
    );
    app.assert_no_server_errors();
}
