//! The exact host origin that Serve compares and writes into its headers.

use axum::body::Body;
use axum::http::HeaderValue;
use axum::http::header::{ACCESS_CONTROL_ALLOW_ORIGIN, CONTENT_SECURITY_POLICY, CONTENT_TYPE};
use axum::response::Response;
use mokly_model::host_origin::HostOrigin;

use super::HostHeaders;

fn headers(value: &str) -> HostHeaders {
    HostHeaders::new(&value.parse::<HostOrigin>().unwrap()).unwrap()
}

#[test]
fn host_origin_matches_only_its_serialized_origin() {
    let parsed = headers("HTTPS://Host.Example:443");
    assert!(parsed.matches(&HeaderValue::from_static("https://host.example")));
    assert!(!parsed.matches(&HeaderValue::from_static("HTTPS://Host.Example:443")));
    assert!(!parsed.matches(&HeaderValue::from_static("https://host.example:443")));
}

#[test]
fn host_origin_headers_name_its_serialized_origin() {
    let mut response = Response::new(Body::empty());
    response.headers_mut().insert(
        CONTENT_TYPE,
        HeaderValue::from_static("text/html; charset=utf-8"),
    );
    headers("HTTPS://Host.Example:443").apply(&mut response);
    assert_eq!(
        response.headers().get(CONTENT_SECURITY_POLICY),
        Some(&HeaderValue::from_static(
            "frame-ancestors 'self' https://host.example"
        ))
    );
    assert_eq!(
        response.headers().get(ACCESS_CONTROL_ALLOW_ORIGIN),
        Some(&HeaderValue::from_static("https://host.example"))
    );
}
