//! The `Retry-After` rule of the answers to the machine's exchange and upgrade.

use std::time::Duration;

use http::header::RETRY_AFTER;
use http::{HeaderMap, StatusCode};

#[cfg(test)]
#[path = "_tests_/retry_tests.rs"]
mod retry_tests;

/// Read the least wait before the next attempt from a 429 or 503 answer.
///
/// Only a positive integer of seconds in `Retry-After` counts. Every other
/// status, a missing header and any other value give `None`, so the caller
/// keeps its own delay.
pub fn retry_after(status: StatusCode, headers: &HeaderMap) -> Option<Duration> {
    if !matches!(
        status,
        StatusCode::TOO_MANY_REQUESTS | StatusCode::SERVICE_UNAVAILABLE
    ) {
        return None;
    }
    let value = headers.get(RETRY_AFTER)?.to_str().ok()?;
    if !value.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let seconds = value.parse().ok()?;
    (seconds > 0).then(|| Duration::from_secs(seconds))
}
