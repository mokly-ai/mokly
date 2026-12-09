//! Literal wire encodings for credentials and URLs in a link grant.

#![allow(clippy::unwrap_used)]

use mkc_auth::runtime::hash;

use super::credentials;
use super::error::Error;
use super::locations::{link_url, viewer_url};

#[test]
fn hex_seed_encodes_a_code_and_token_without_padding() {
    let seed = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
    let code = credentials::code(seed).unwrap();
    assert_eq!(code, "ABEiM0RVZneImaq7zN3u_w");
    assert_eq!(
        hash(&code),
        "c7c42e164f4a919977d8e105863a7ba5a6d68eb45f853a19b9a022cd420d0355"
    );
    assert_eq!(
        credentials::token(seed).unwrap(),
        "ABEiM0RVZneImaq7zN3u_wARIjNEVWZ3iJmqu8zd7v8"
    );
}

#[test]
fn malformed_seed_returns_an_internal_error() {
    for (name, seed) in [
        ("short seed", "00".into()),
        ("non-hex seed", "+1".repeat(32)),
    ] {
        assert!(
            matches!(credentials::token(&seed), Err(Error::Internal(_))),
            "{name}"
        );
    }
}

#[test]
fn link_url_selects_the_websocket_scheme_and_keeps_the_authority() {
    for (origin, expected) in [
        (
            "https://api.example.com:8443",
            "wss://api.example.com:8443/v1/connect/link",
        ),
        (
            "http://127.0.0.1:8080",
            "ws://127.0.0.1:8080/v1/connect/link",
        ),
    ] {
        assert_eq!(link_url(origin).unwrap(), expected, "{origin}");
    }
}

#[test]
fn viewer_url_encodes_the_branch_as_one_query_value() {
    assert_eq!(
        viewer_url(
            "https://app.example.com",
            &"acme".parse().unwrap(),
            &"widgets".parse().unwrap(),
            "topic/work in progress",
        )
        .unwrap(),
        "https://app.example.com/acme/widgets/branches?branch=topic%2Fwork+in+progress"
    );
}
