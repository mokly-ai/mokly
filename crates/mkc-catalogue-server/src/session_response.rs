//! Forward only Serve's allowed response fields and data frames.

use axum::body::Body;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use http_body_util::BodyExt;
use mkc_session_host::LinkBody;
use mkc_session_host::capability::SCREEN_CAPABILITY_SECONDS;
use url::Url;

use crate::error::{Error, ErrorResultExt, Result};
use crate::response;

pub(crate) const SCREEN_COOKIE: &str = "__Host-mkc_screens";

pub(crate) fn exchanged(value: &str) -> Result<Response> {
    with_cookie(
        StatusCode::NO_CONTENT.into_response(),
        value,
        SCREEN_CAPABILITY_SECONDS,
    )
}

pub(crate) fn unauthorized() -> Result<Response> {
    with_cookie(response::failure(Error::Unauthorized), "", 0)
}

pub(crate) fn refused(origin: Option<&HeaderValue>) -> Response {
    let mut response = response::failure(Error::InvalidRequest);
    if let Some(origin) = origin {
        let headers = response.headers_mut();
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin.clone());
        headers.insert(
            header::ACCESS_CONTROL_ALLOW_CREDENTIALS,
            HeaderValue::from_static("true"),
        );
        headers.insert(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            HeaderValue::from_static("x-request-id"),
        );
    }
    response
}

fn with_cookie(mut response: Response, value: &str, max_age: i64) -> Result<Response> {
    let mut cookie = HeaderValue::from_str(&format!(
        "{SCREEN_COOKIE}={value}; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age={max_age}"
    ))
    .context("build screen capability cookie")?;
    cookie.set_sensitive(true);
    response.headers_mut().insert(header::SET_COOKIE, cookie);
    Ok(response)
}

pub(crate) fn from_serve(source: Response<LinkBody>, head: bool, request_url: &Url) -> Response {
    let (parts, body) = source.into_parts();
    let mut response = Response::new(if head {
        Body::empty()
    } else {
        Body::from_stream(body.into_data_stream())
    });
    *response.status_mut() = parts.status;
    let headers = response.headers_mut();
    for name in [
        header::CONTENT_TYPE,
        header::CONTENT_ENCODING,
        header::CONTENT_LENGTH,
        header::ETAG,
        header::LAST_MODIFIED,
        header::RETRY_AFTER,
    ] {
        for value in parts.headers.get_all(&name) {
            headers.append(&name, value.clone());
        }
    }
    for value in parts.headers.get_all(header::LOCATION) {
        if let Some(location) = value
            .to_str()
            .ok()
            .and_then(|value| local_location(value, request_url))
        {
            headers.append(header::LOCATION, location);
        }
    }
    response
}

fn local_location(value: &str, request_url: &Url) -> Option<HeaderValue> {
    let location = request_url.join(value).ok()?;
    if location.origin() != request_url.origin() {
        return None;
    }
    HeaderValue::from_str(location.as_str()).ok()
}

#[cfg(test)]
#[path = "_tests_/session_response_tests.rs"]
mod tests;
