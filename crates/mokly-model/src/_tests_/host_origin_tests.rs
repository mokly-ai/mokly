//! The host origin rule and the exact serialized form that it keeps.

use super::{HostOrigin, HostOriginError, stable};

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
        ("custom://a%3Bb", "custom://a%3bb"),
    ] {
        assert_eq!(
            value.parse::<HostOrigin>().as_ref().map(HostOrigin::as_str),
            Ok(expected),
            "{value}"
        );
        assert_eq!(
            expected
                .parse::<HostOrigin>()
                .as_ref()
                .map(HostOrigin::as_str),
            Ok(expected),
            "round trip of {value}"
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
        assert_eq!(
            invalid.parse::<HostOrigin>(),
            Err(HostOriginError::Invalid),
            "{invalid:?}"
        );
    }
    for wildcard in [
        "https://*",
        "https://*.example.com",
        "https://%2A",
        "https://＊.example",
        "custom://*",
        "mokly-app://desk*top",
        "https://*;b",
    ] {
        assert_eq!(
            wildcard.parse::<HostOrigin>(),
            Err(HostOriginError::Wildcard),
            "{wildcard:?}"
        );
    }
    for separator in [
        "https://a.example;b",
        "https://a.example,b",
        "https://a.example%3Bb",
        "https://a.example%2Cb",
        "https://a.example；b",
        "https://a.example，b",
        "custom://a.example;b",
        "custom://a,b",
    ] {
        assert_eq!(
            separator.parse::<HostOrigin>(),
            Err(HostOriginError::Separator),
            "{separator:?}"
        );
    }
}

#[test]
fn host_origin_refuses_a_built_form_that_does_not_parse_to_itself() {
    for form in ["HTTPS://App.Example", "https://app.example/", "custom://"] {
        assert_eq!(
            stable(form.to_owned()),
            Err(HostOriginError::Invalid),
            "{form:?}"
        );
    }
}
