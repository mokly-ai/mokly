//! Exact Stripe endpoint, query, form, and idempotency contract for the double.

use std::collections::BTreeMap;

use mkc_domain::billing::CATALOGUE;
use serde_json::Value;
use url::form_urlencoded;

use super::StripeResponse;
use super::meter_routes::{create_meter, update_meter};
use super::price_routes::{create_price, update_price};
use super::state::State;

const PRODUCTS_URL: &str = "/v1/products?limit=100";
const LOOKUP_PRICES_URL: &str = "/v1/prices?active=true&lookup_keys%5B%5D=mokly_team_editor_usd_month&lookup_keys%5B%5D=mokly_team_collaborator_usd_month&expand%5B%5D=data.product&limit=10";
const LOOKUP_OVERAGE_URL: &str = "/v1/prices?active=true&lookup_keys%5B%5D=mokly_team_agent_overage_usd_month&expand%5B%5D=data.product&limit=10";

pub(super) fn route(
    method: &str,
    url: &str,
    body: &str,
    idempotency_key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    match (method, url) {
        ("GET", PRODUCTS_URL) => empty_read(body, idempotency_key, state.products_body()),
        ("GET", LOOKUP_PRICES_URL) => {
            empty_read(body, idempotency_key, state.lookup_prices_body(false)?)
        }
        ("GET", LOOKUP_OVERAGE_URL) => {
            empty_read(body, idempotency_key, state.lookup_prices_body(true)?)
        }
        ("GET", "/v1/billing/meters?limit=100&status=active") => {
            empty_read(body, idempotency_key, state.meter_list())
        }
        ("POST", "/v1/billing/meters") => create_meter(body, idempotency_key, state),
        ("POST", _) if url.starts_with("/v1/billing/meters/") => {
            update_meter(url, body, idempotency_key, state)
        }
        ("GET", _) if url.starts_with("/v1/prices?product=") => {
            empty_read(body, idempotency_key, product_prices(url, state)?)
        }
        ("GET", _) if url.starts_with("/v1/prices/") => {
            retrieve_price(url, body, idempotency_key, state)
        }
        ("POST", "/v1/products") => create_product(body, idempotency_key, state),
        ("POST", "/v1/prices") => create_price(body, idempotency_key, state),
        ("POST", _) if url.starts_with("/v1/products/") => {
            update_product(url, body, idempotency_key, state)
        }
        ("POST", _) if url.starts_with("/v1/prices/") => {
            update_price(url, body, idempotency_key, state)
        }
        _ => Err(format!("unexpected Stripe route {method} {url}")),
    }
}

pub(super) fn empty_read(
    body: &str,
    idempotency_key: Option<&str>,
    response: Value,
) -> Result<StripeResponse, String> {
    if !body.is_empty() || idempotency_key.is_some() {
        return Err("GET request carried a body or idempotency key".to_owned());
    }
    Ok(StripeResponse::ok(response))
}

fn product_prices(url: &str, state: &State) -> Result<Value, String> {
    let prefix = "/v1/prices?product=";
    let Some(remainder) = url.strip_prefix(prefix) else {
        return Err("invalid product-price query".to_owned());
    };
    let Some((product, suffix)) = remainder.split_once('&') else {
        return Err("product-price query missing filters".to_owned());
    };
    if suffix != "active=true&limit=100" {
        return Err(format!("unexpected product-price query {url}"));
    }
    state.product_prices_body(product)
}

fn create_product(
    body: &str,
    idempotency_key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    require_key(
        idempotency_key,
        &format!("product-create:{}:", CATALOGUE.product.lookup_key),
    )?;
    let expected = vec![
        ("active", "true"),
        ("metadata[mokly_lookup_key]", CATALOGUE.product.lookup_key),
        ("name", CATALOGUE.product.name),
    ];
    require_form(body, &expected)?;
    Ok(StripeResponse::ok(
        state.create_product(CATALOGUE.product.name),
    ))
}

fn update_product(
    url: &str,
    body: &str,
    idempotency_key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    let id = path_id(url, "/v1/products/")?;
    require_key(idempotency_key, &format!("product-update:{id}:"))?;
    let expected = vec![
        ("active", "true"),
        ("metadata[mokly_lookup_key]", CATALOGUE.product.lookup_key),
        ("name", CATALOGUE.product.name),
    ];
    require_form(body, &expected)?;
    Ok(StripeResponse::ok(
        state.update_product(id, CATALOGUE.product.name)?,
    ))
}

fn retrieve_price(
    url: &str,
    body: &str,
    idempotency_key: Option<&str>,
    state: &State,
) -> Result<StripeResponse, String> {
    let id = path_id(url, "/v1/prices/")?;
    if !body.is_empty() || idempotency_key.is_some() {
        return Err("GET request carried a body or idempotency key".to_owned());
    }
    match state.price_body(id)? {
        Some(price) => Ok(StripeResponse::ok(price)),
        None => Ok(StripeResponse {
            status: 404,
            body: serde_json::json!({
                "error": {
                    "type": "invalid_request_error",
                    "code": "resource_missing",
                    "message": "fixture price missing"
                }
            }),
        }),
    }
}

pub(super) fn parsed_form(body: &str) -> BTreeMap<String, String> {
    form_urlencoded::parse(body.as_bytes())
        .map(|(key, value)| (key.into_owned(), value.into_owned()))
        .collect()
}

pub(super) fn require_form(body: &str, expected: &[(&str, &str)]) -> Result<(), String> {
    let actual = form_urlencoded::parse(body.as_bytes())
        .map(|(key, value)| (key.into_owned(), value.into_owned()))
        .collect::<Vec<_>>();
    let expected = expected
        .iter()
        .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
        .collect::<Vec<_>>();
    if actual == expected {
        Ok(())
    } else {
        Err(format!("unexpected form {actual:?}, expected {expected:?}"))
    }
}

pub(super) fn required<'a>(
    form: &'a BTreeMap<String, String>,
    key: &str,
) -> Result<&'a str, String> {
    form.get(key)
        .map(String::as_str)
        .ok_or_else(|| format!("missing form field {key}"))
}

pub(super) fn path_id<'a>(url: &'a str, prefix: &str) -> Result<&'a str, String> {
    url.strip_prefix(prefix)
        .filter(|id| !id.is_empty() && !id.contains(['/', '?', '#']))
        .ok_or_else(|| format!("invalid write path {url}"))
}

pub(super) fn require_key(key: Option<&str>, prefix: &str) -> Result<(), String> {
    let Some(scoped) = key.and_then(|key| key.strip_prefix("mokly-catalogue:")) else {
        return Err("idempotency key omitted the catalogue prefix".to_owned());
    };
    let Some((run, remainder)) = scoped.split_once(':') else {
        return Err("idempotency key omitted the run identifier".to_owned());
    };
    if run.len() != 32
        || !run
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return Err("idempotency run was not 32 lowercase hex characters".to_owned());
    }
    let Some(suffix) = remainder.strip_prefix(prefix) else {
        return Err(format!("idempotency key did not contain {prefix}"));
    };
    if suffix.len() == 32
        && suffix
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        Ok(())
    } else {
        Err("idempotency digest was not 32 lowercase hex characters".to_owned())
    }
}
