//! Screen routing errors come from the internal marker.

#![allow(clippy::unwrap_used)]

use axum::http::{Response, StatusCode};

use super::super::test_support::empty_body;
use super::{ScreenError, screen_result};

#[test]
fn replica_client_maps_the_marker_and_keeps_unmarked_responses() {
    for (status, marker, expected) in [
        (421, "not-held", ScreenError::NotHeld),
        (503, "closed", ScreenError::Closed),
        (502, "failed", ScreenError::Failed),
        (400, "invalid", ScreenError::Failed),
    ] {
        let response = Response::builder()
            .status(status)
            .header("mokly-screen-error", marker)
            .body(empty_body())
            .unwrap();
        assert_eq!(screen_result(response).err(), Some(expected), "{marker}");
    }
    let response = Response::builder()
        .status(503)
        .header("x-from-machine", "serve")
        .body(empty_body())
        .unwrap();
    let passed = screen_result(response).unwrap();
    assert_eq!(passed.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(passed.headers()["x-from-machine"], "serve");
}
