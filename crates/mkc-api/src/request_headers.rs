//! Header and session-cookie extraction shared by REST and WebSocket requests.

use std::result;

use axum::http::HeaderMap;

use crate::error::{ApiError, Result};
use crate::operation::Operation;

pub(crate) fn text<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers.get(name)?.to_str().ok()
}

pub(crate) fn session_credential(headers: &HeaderMap) -> Option<&str> {
    headers
        .get_all("cookie")
        .iter()
        .filter_map(|header| header.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|cookie| cookie.trim().strip_prefix("mkc_session="))
}

/// Invalid bearer header syntax or cardinality.
pub(crate) struct InvalidBearer;

/// Read exactly one bearer value when there is an authorization header.
pub(crate) fn bearer(headers: &HeaderMap) -> result::Result<Option<&str>, InvalidBearer> {
    let mut values = headers.get_all("authorization").iter();
    let Some(value) = values.next() else {
        return Ok(None);
    };
    if values.next().is_some() {
        return Err(InvalidBearer);
    }
    value
        .to_str()
        .ok()
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(Some)
        .ok_or(InvalidBearer)
}

/// Read the bearer for a REST route and reject mixed credential types.
pub(crate) fn rest_bearer(
    headers: &HeaderMap,
    operation: Operation,
    has_session: bool,
) -> Result<Option<&str>> {
    match bearer(headers) {
        Ok(None) => Ok(None),
        Ok(Some(_)) | Err(_) if has_session => Err(ApiError::ValidationFailed),
        Ok(bearer) => Ok(bearer),
        Err(_) if operation.checks_bearer_scope() => Err(ApiError::Unauthenticated),
        Err(_) => Ok(None),
    }
}
