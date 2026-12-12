//! Stripe price writes exercised by the catalogue command tests.

use std::collections::BTreeMap;

use mkc_domain::billing::{CATALOGUE, PRICE_SEAT_KIND_METADATA};

use super::StripeResponse;
use super::meter_state::METER;
use super::models::NewPrice;
use super::routes::{parsed_form, path_id, require_form, require_key, required};
use super::state::State;

pub(super) fn create_price(
    body: &str,
    idempotency_key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    let form = parsed_form(body);
    let lookup_key = required(&form, "lookup_key")?;
    let seat = CATALOGUE
        .seats
        .iter()
        .find(|seat| seat.lookup_key == lookup_key);
    let overage = CATALOGUE.overage;
    let (unit_price, nickname, tax, usage_type, meter) = match seat {
        Some(seat) => (
            seat.unit_amount_cents,
            seat.nickname,
            seat.tax_behavior,
            CATALOGUE.usage_type,
            None,
        ),
        None if lookup_key == overage.lookup_key => (
            overage.unit_amount_cents,
            overage.nickname,
            overage.tax_behavior,
            overage.usage_type,
            Some(METER),
        ),
        None => return Err(format!("unknown price lookup key {lookup_key}")),
    };
    let holder = state.lookup_holder(lookup_key);
    let prefix = match holder {
        Some(ref id) => format!("price-replace:{id}:"),
        None => format!("price-create:{lookup_key}:"),
    };
    require_key(idempotency_key, &prefix)?;
    let mut metadata = BTreeMap::new();
    if let Some(id) = &holder {
        metadata.insert("mokly_replaces".to_owned(), id.clone());
    }
    let mut expected = vec![("currency", CATALOGUE.currency), ("lookup_key", lookup_key)];
    if let Some(id) = &holder {
        expected.push(("metadata[mokly_replaces]", id));
    }
    if let Some(seat) = seat {
        let kind = seat.kind.as_str();
        expected.push(("metadata[mokly_seat_kind]", kind));
        metadata.insert("mokly_seat_kind".to_owned(), kind.to_owned());
    }
    expected.extend([
        ("nickname", nickname),
        ("product", required(&form, "product")?),
        ("recurring[interval]", CATALOGUE.interval),
        ("recurring[interval_count]", "1"),
    ]);
    if let Some(meter) = meter {
        expected.push(("recurring[meter]", meter));
    }
    expected.extend([
        ("recurring[usage_type]", usage_type),
        ("tax_behavior", tax.as_str()),
        ("transfer_lookup_key", "true"),
        ("unit_amount", required(&form, "unit_amount")?),
    ]);
    require_form(body, &expected)?;
    let unit_amount = required(&form, "unit_amount")?
        .parse::<i64>()
        .map_err(|_| "invalid unit amount".to_owned())?;
    if unit_amount != i64::from(unit_price) {
        return Err(format!("unexpected unit amount {unit_amount}"));
    }
    Ok(StripeResponse::ok(state.create_price(NewPrice {
        product: required(&form, "product")?.to_owned(),
        unit_amount,
        currency: CATALOGUE.currency.to_owned(),
        interval: CATALOGUE.interval.to_owned(),
        usage_type: usage_type.to_owned(),
        lookup_key: lookup_key.to_owned(),
        nickname: nickname.to_owned(),
        tax_behavior: tax.as_str().to_owned(),
        meter: meter.map(str::to_owned),
        metadata,
    })?))
}

pub(super) fn update_price(
    url: &str,
    body: &str,
    idempotency_key: Option<&str>,
    state: &mut State,
) -> Result<StripeResponse, String> {
    let id = path_id(url, "/v1/prices/")?;
    let form = parsed_form(body);
    if form.get("active").is_some_and(|value| value == "false") {
        require_key(idempotency_key, &format!("price-archive:{id}:"))?;
        require_form(body, &[("active", "false")])?;
        return Ok(StripeResponse::ok(state.archive_price(id)?));
    }
    require_key(idempotency_key, &format!("price-update:{id}:"))?;
    let seat_kind = form.get(&format!("metadata[{PRICE_SEAT_KIND_METADATA}]"));
    if required(&form, "nickname")? == CATALOGUE.overage.nickname {
        let mut expected = vec![("nickname", CATALOGUE.overage.nickname)];
        if seat_kind.is_some() {
            expected.push(("metadata[mokly_seat_kind]", ""));
        }
        require_form(body, &expected)?;
        return Ok(StripeResponse::ok(state.update_price(
            id,
            CATALOGUE.overage.nickname,
            seat_kind.map(String::as_str),
        )?));
    }
    let seat_kind = seat_kind.ok_or_else(|| "missing seat kind".to_owned())?;
    let Some(seat) = CATALOGUE
        .seats
        .iter()
        .find(|seat| seat.kind.as_str() == seat_kind)
    else {
        return Err(format!("unknown seat kind {seat_kind}"));
    };
    require_form(
        body,
        &[
            ("metadata[mokly_seat_kind]", seat.kind.as_str()),
            ("nickname", seat.nickname),
        ],
    )?;
    Ok(StripeResponse::ok(state.update_price(
        id,
        seat.nickname,
        Some(seat.kind.as_str()),
    )?))
}
