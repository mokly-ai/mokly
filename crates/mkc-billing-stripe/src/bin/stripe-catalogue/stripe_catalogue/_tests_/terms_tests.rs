//! Shared overage meter and price term checks at the catalogue boundary.

use std::sync::Arc;

use mkc_billing_interface::catalogue_provider::{CatalogueProvider, CatalogueProviderMock};
use mkc_billing_interface::meter::Meter;
use mkc_billing_interface::objects::Price;
use mkc_billing_interface::provider::{BillingProvider, BillingProviderMock};
use unimock::{MockFn, Unimock, matching};

use super::archive_support::fixed_run_ids;
use super::fixtures::{
    catalogue, overage_meter, overage_price, price, product, quantity_transform,
};
use crate::stripe_catalogue::sync::{CatalogueSync, ProviderCatalogueSync, SyncResult};

#[test]
fn overage_quantity_transform_is_replaced() {
    let mut old = overage_price();
    old.transform_quantity = Some(quantity_transform());
    assert_replaced(old);
}

#[test]
fn overage_interval_count_is_replaced() {
    let mut old = overage_price();
    old.recurring.as_mut().unwrap().interval_count = 3;
    assert_replaced(old);
}

#[test]
fn dry_run_with_no_active_meter_would_replace_a_meterless_overage_price() {
    let mut old = overage_price();
    old.recurring.as_mut().unwrap().meter = None;
    let provider = Arc::new(Unimock::new((
        CatalogueProviderMock::list_products
            .next_call(matching!())
            .returns(Ok(vec![product("prod_team", true, 1)])),
        BillingProviderMock::list_prices_by_lookup_keys
            .next_call(matching!())
            .returns(Ok(vec![
                price(0, "price_editor"),
                price(1, "price_collaborator"),
            ])),
        CatalogueProviderMock::list_active_meters
            .next_call(matching!())
            .returns(Ok(Vec::new())),
        BillingProviderMock::list_prices_by_lookup_keys
            .next_call(matching!())
            .returns(Ok(vec![old])),
    )));
    let catalogue_provider: Arc<dyn CatalogueProvider + Send + Sync> = provider.clone();
    let billing_provider: Arc<dyn BillingProvider + Send + Sync> = provider;
    let lines = ProviderCatalogueSync {
        catalogue_provider,
        billing_provider,
        run_ids: fixed_run_ids(),
    }
    .sync(&catalogue(), false)
    .unwrap();
    assert_eq!(
        lines.last().map(ToString::to_string),
        Some(
            "price mokly_team_agent_overage_usd_month would replace price_agent_overage -> pending"
                .into()
        )
    );
}

#[test]
fn incompatible_meter_terms_fail_with_the_meter_field() {
    let mut window = overage_meter();
    window.event_time_window = Some(Some("day".into()));
    let mut payload = overage_meter();
    payload.customer_mapping.as_mut().unwrap().event_payload_key = "account_id".into();
    for (meter, field) in [
        (window, "event_time_window"),
        (payload, "customer_mapping.event_payload_key"),
    ] {
        let error = sync_with_meter(meter).unwrap_err().error;
        assert_eq!(
            error.to_string(),
            format!("error incompatible-meter id=mtr_team_overage field={field}")
        );
    }
}

fn assert_replaced(old: Price) {
    let mut replacement = overage_price();
    replacement.id = "price_overage_new".into();
    let provider = Arc::new(Unimock::new((
        CatalogueProviderMock::list_products
            .next_call(matching!())
            .returns(Ok(vec![product("prod_team", true, 1)])),
        BillingProviderMock::list_prices_by_lookup_keys
            .next_call(matching!())
            .returns(Ok(vec![
                price(0, "price_editor"),
                price(1, "price_collaborator"),
            ])),
        CatalogueProviderMock::list_active_meters
            .next_call(matching!())
            .returns(Ok(vec![overage_meter()])),
        BillingProviderMock::list_prices_by_lookup_keys
            .next_call(matching!())
            .returns(Ok(vec![old])),
        CatalogueProviderMock::create_price
            .next_call(
                matching!((input) if input.replaces.as_deref() == Some("price_agent_overage")),
            )
            .returns(Ok(replacement)),
    )));
    let catalogue_provider: Arc<dyn CatalogueProvider + Send + Sync> = provider.clone();
    let billing_provider: Arc<dyn BillingProvider + Send + Sync> = provider;
    let lines = ProviderCatalogueSync {
        catalogue_provider,
        billing_provider,
        run_ids: fixed_run_ids(),
    }
    .sync(&catalogue(), true)
    .unwrap();
    assert_eq!(
        lines.last().map(ToString::to_string),
        Some("price mokly_team_agent_overage_usd_month replaced price_agent_overage -> price_overage_new".into())
    );
}

fn sync_with_meter(meter: Meter) -> SyncResult {
    let provider = Arc::new(Unimock::new((
        CatalogueProviderMock::list_products
            .next_call(matching!())
            .returns(Ok(vec![product("prod_team", true, 1)])),
        BillingProviderMock::list_prices_by_lookup_keys
            .next_call(matching!())
            .returns(Ok(vec![
                price(0, "price_editor"),
                price(1, "price_collaborator"),
            ])),
        CatalogueProviderMock::list_active_meters
            .next_call(matching!())
            .returns(Ok(vec![meter])),
    )));
    let catalogue_provider: Arc<dyn CatalogueProvider + Send + Sync> = provider.clone();
    let billing_provider: Arc<dyn BillingProvider + Send + Sync> = provider;
    ProviderCatalogueSync {
        catalogue_provider,
        billing_provider,
        run_ids: fixed_run_ids(),
    }
    .sync(&catalogue(), false)
}
