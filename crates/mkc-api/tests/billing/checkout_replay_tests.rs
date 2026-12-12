//! A pending Checkout replays its saved Stripe form: the form of an earlier API
//! revision, and a metered line saved while the metered writes were on.

use chrono::Duration;
use mkc_auth::runtime::Runtime;
use mkc_store_interface::billing_checkout::BillingCheckoutSession;
use mkc_store_interface::billing_customer::BillingCustomer;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::harness::{APP, Harness};
use super::review_fixes_support::{checkout_calls, create_workspace, field, parse_workspace};
use super::stripe_double::{COLLABORATOR_PRICE, EDITOR_PRICE, OVERAGE_PRICE};
use super::stripe_scenarios::PriceScenario;
use crate::contract_client::ContractResponse;

#[test]
fn pending_checkout_of_the_previous_release_replays_its_original_form() {
    let Some(app) = Harness::start_with_overage_writes(PriceScenario::VerifiedOverage, true) else {
        return;
    };
    let (workspace, reservation) = save_pending_checkout(&app, "Checkout before rollout", None);
    let id = reservation.id.to_string();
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

    let retry = press_upgrade(&app, &workspace);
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

/// The release value governs new Checkout requests only. A request that the
/// API saved while the metered writes were on keeps its metered line when the
/// writes are off again, because Stripe refuses a changed form under the saved
/// key.
#[test]
fn saved_metered_line_replays_while_the_metered_writes_are_off() {
    let Some(app) = Harness::start_with_overage_writes(PriceScenario::VerifiedOverage, false)
    else {
        return;
    };
    let (workspace, reservation) =
        save_pending_checkout(&app, "Checkout after writes off", Some(OVERAGE_PRICE));

    let response = press_upgrade(&app, &workspace);
    app.json(response, 201);
    let calls = checkout_calls(&app);
    assert_eq!(calls.len(), 1);
    assert_eq!(
        calls[0].idempotency_key.as_deref(),
        Some(reservation.idempotency_key.as_str())
    );
    assert_eq!(field(&calls[0], "line_items[0][price]"), Some(EDITOR_PRICE));
    assert_eq!(
        field(&calls[0], "line_items[1][price]"),
        Some(OVERAGE_PRICE)
    );
    assert_eq!(field(&calls[0], "line_items[1][quantity]"), None);
    app.assert_no_server_errors();
}

/// Create a workspace, then save its Stripe customer and an unexpired Checkout
/// request with no Stripe session, as a request whose first send had an
/// unknown outcome.
fn save_pending_checkout(
    app: &Harness,
    name: &str,
    overage_price_id: Option<&str>,
) -> (String, BillingCheckoutSession) {
    let workspace = create_workspace(app, name);
    let organization = parse_workspace(&workspace);
    let slug = name.to_ascii_lowercase().replace(' ', "-");
    let reserved_at = app.runtime.now();
    let id = Uuid::now_v7();
    let billing_url = format!("{APP}/{slug}/-/settings/billing");
    let reservation = BillingCheckoutSession {
        id,
        organization_id: organization,
        provider_customer_id: "cus_fixture".into(),
        editor_price_id: EDITOR_PRICE.into(),
        editor_quantity: 1,
        collaborator_price_id: COLLABORATOR_PRICE.into(),
        collaborator_quantity: 0,
        overage_price_id: overage_price_id.map(Into::into),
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
    (workspace, reservation)
}

fn press_upgrade(app: &Harness, workspace: &str) -> ContractResponse {
    app.request(
        Method::POST,
        &format!("/v1/workspaces/{workspace}/billing/checkout"),
    )
    .json(&json!({}))
    .send()
    .unwrap()
}
