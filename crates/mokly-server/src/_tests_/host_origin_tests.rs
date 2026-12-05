//! Host origin syntax and exact wire spelling.

use super::{HostOrigin, HostOriginError};

#[test]
fn host_origin_requires_one_serialized_url_origin() {
    for valid in [
        "https://host.example",
        "HTTPS://HOST.EXAMPLE:443",
        "mokly-app://desktop",
        "custom://éxample",
        "http://[::1]:43127",
    ] {
        let parsed: HostOrigin = valid.parse().unwrap();
        assert_eq!(parsed.origin.as_bytes(), valid.as_bytes(), "{valid}");
        assert_eq!(
            parsed.ancestors.as_bytes(),
            format!("frame-ancestors 'self' {valid}").as_bytes(),
            "{valid}"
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
}
