//! The `Retry-After` wait of each answer status and header value.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::time::Duration;

use http::header::RETRY_AFTER;
use http::{HeaderMap, HeaderValue, StatusCode};

use super::retry_after;

#[test]
fn waits_only_for_a_positive_integer_retry_after_of_a_429_or_503() {
    for (status, value, seconds) in [
        (429, Some("3"), Some(3)),
        (503, Some("45"), Some(45)),
        (429, Some("86400"), Some(86_400)),
        (503, Some("007"), Some(7)),
        (500, Some("7"), None),
        (502, Some("7"), None),
        (504, Some("7"), None),
        (404, Some("7"), None),
        (200, Some("7"), None),
        (429, None, None),
        (503, None, None),
        (429, Some("0"), None),
        (503, Some("+7"), None),
        (503, Some("-7"), None),
        (503, Some("7.5"), None),
        (503, Some(" 7"), None),
        (503, Some(""), None),
        (503, Some("é"), None),
        (503, Some("Fri, 04 Dec 2026 08:00:00 GMT"), None),
        (429, Some("18446744073709551616"), None),
    ] {
        let mut headers = HeaderMap::new();
        if let Some(value) = value {
            headers.insert(
                RETRY_AFTER,
                HeaderValue::from_bytes(value.as_bytes()).unwrap(),
            );
        }
        assert_eq!(
            retry_after(StatusCode::from_u16(status).unwrap(), &headers),
            seconds.map(Duration::from_secs),
            "{status} {value:?}"
        );
    }
}
