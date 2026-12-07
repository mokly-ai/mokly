//! Host origin syntax and exact wire spelling.

use axum::http::HeaderValue;

use super::{HostOrigin, HostOriginError};

#[test]
fn host_origin_requires_one_serialized_url_origin() {
    for (value, expected) in [
        ("https://host.example", "https://host.example"),
        ("HTTPS://HOST.EXAMPLE:443", "https://host.example"),
        ("ws://Host.Example:80", "ws://host.example"),
        ("HTTP://0x7f.1:080", "http://127.0.0.1"),
        ("https://héllo.example", "https://xn--hllo-bpa.example"),
        ("http://[::1]:43127", "http://[::1]:43127"),
        ("mokly-app://desktop", "mokly-app://desktop"),
        ("Mokly-App://Desktop:0443", "mokly-app://desktop:443"),
        ("custom://éxample", "custom://%c3%a9xample"),
        ("custom://%2A", "custom://%2a"),
    ] {
        let parsed: HostOrigin = value.parse().unwrap();
        assert_eq!(parsed.origin.as_bytes(), expected.as_bytes(), "{value}");
        assert_eq!(
            parsed.ancestors.as_bytes(),
            format!("frame-ancestors 'self' {expected}").as_bytes(),
            "{value}"
        );
    }
    for invalid in [
        "",
        "null",
        "https:host.example",
        "https://host.example/",
        "https://host.example\\",
        "https://host.example?",
        "https://host.example#",
        "https://user@host.example",
        "https://host.example:",
        "custom://host\u{00a0}example",
        "custom://host\u{0080}example",
        "https://[invalid]",
        "custom://",
        "FiLe://host.example",
    ] {
        assert!(
            matches!(invalid.parse::<HostOrigin>(), Err(HostOriginError::Invalid)),
            "accepted {invalid:?}"
        );
    }
    for wildcard in [
        "https://*",
        "https://*.example.com",
        "https://%2A",
        "https://＊.example",
        "custom://*",
        "mokly-app://desk*top",
    ] {
        assert!(
            matches!(
                wildcard.parse::<HostOrigin>(),
                Err(HostOriginError::Wildcard)
            ),
            "accepted {wildcard:?}"
        );
    }
}

#[test]
fn host_origin_matches_only_its_serialized_origin() {
    let parsed: HostOrigin = "HTTPS://Host.Example:443".parse().unwrap();
    assert!(parsed.matches(&HeaderValue::from_static("https://host.example")));
    assert!(!parsed.matches(&HeaderValue::from_static("HTTPS://Host.Example:443")));
    assert!(!parsed.matches(&HeaderValue::from_static("https://host.example:443")));
}
