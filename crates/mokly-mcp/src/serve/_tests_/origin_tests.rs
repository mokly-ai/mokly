//! The rules of `MOKLY_SERVE_ORIGIN` and the addresses under the origin.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::ffi::OsStr;
use std::os::unix::ffi::OsStrExt;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::{namespace, routes};

use super::{OriginError, ServeOrigin};

#[test]
fn accepts_an_http_origin_with_an_empty_or_root_path() {
    for (value, origin) in [
        ("http://127.0.0.1:4173", "http://127.0.0.1:4173"),
        ("http://127.0.0.1:4173/", "http://127.0.0.1:4173"),
        ("HTTP://LocalHost:80", "http://localhost"),
        ("http://[::1]:43127", "http://[::1]:43127"),
    ] {
        let parsed = ServeOrigin::from_setting(Some(OsStr::new(value)));
        assert_eq!(
            parsed
                .as_ref()
                .map(|parsed| (parsed.to_string(), parsed.index().to_string())),
            Ok((
                origin.to_owned(),
                format!("{origin}/{}", namespace::viewer("index.json"))
            )),
            "{value}"
        );
    }
}

#[test]
fn refuses_a_missing_an_empty_and_an_invalid_value() {
    assert_eq!(ServeOrigin::from_setting(None), Err(OriginError::Missing));
    assert_eq!(
        ServeOrigin::from_setting(Some(OsStr::new(""))),
        Err(OriginError::Missing)
    );
    for value in [
        "https://127.0.0.1:4173",
        "http://user@127.0.0.1:4173",
        "http://user:secret@127.0.0.1:4173",
        "http://127.0.0.1:4173/serve",
        "http://127.0.0.1:4173/?",
        "http://127.0.0.1:4173?page=1",
        "http://127.0.0.1:4173/#top",
        "127.0.0.1:4173",
        "file:///tmp/serve",
        " http://127.0.0.1:4173 x",
    ] {
        assert_eq!(
            ServeOrigin::from_setting(Some(OsStr::new(value))),
            Err(OriginError::Invalid),
            "{value}"
        );
    }
    assert_eq!(
        ServeOrigin::from_setting(Some(OsStr::from_bytes(b"http://127.0.0.1:\xff"))),
        Err(OriginError::Invalid)
    );
}

#[test]
fn each_refusal_gives_its_tool_error_text() {
    assert_eq!(
        OriginError::Missing.message(),
        "MOKLY_SERVE_ORIGIN is not set, so the server cannot reach serve. mokly connect sets it. Or set it to the address of a running mokly serve, such as http://127.0.0.1:4173."
    );
    assert_eq!(
        OriginError::Invalid.message(),
        "MOKLY_SERVE_ORIGIN must be an http: origin, such as http://127.0.0.1:4173."
    );
}

#[test]
fn a_document_address_encodes_its_route_under_the_generated_namespace() {
    let origin = ServeOrigin::from_setting(Some(OsStr::new("http://127.0.0.1:4173/")));
    let route = routes::view("example/a b+(c)/ü", Viewport::Desktop, ColorScheme::Dark);
    assert_eq!(
        origin.map(|origin| origin.document(&route).to_string()),
        Ok(format!(
            "http://127.0.0.1:4173/{}",
            routes::encode(&namespace::generated(&route))
        ))
    );
}
