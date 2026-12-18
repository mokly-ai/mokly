//! Check validation, option precedence, and label cleaning.

use mokly_publish::redaction::Secret;
use unimock::{MockFn, Unimock, matching};

use crate::errors::Failure;
use crate::grammar::Connect;

use super::{HostNameMock, Settings};

#[test]
fn connect_prefers_options_and_cuts_a_clean_label_at_a_utf8_boundary() {
    let mut options = blank_options();
    options.endpoint = Some("https://host.example/exchange?q=a=b".into());
    options.code = Some(Secret::new("-code_1"));
    options.name = Some(format!("{}\u{7}é€", "a".repeat(97)));
    let mock = Unimock::new(());
    let settings = Settings::new(&options, Some("no URL"), Some("bad code"), &mock).unwrap();
    assert_eq!(
        settings.endpoint.as_url().as_str(),
        "https://host.example/exchange?q=a=b"
    );
    assert_eq!(settings.code.expose(), "-code_1");
    assert_eq!(settings.label, format!("{}é", "a".repeat(97)));

    let host = Unimock::new(
        HostNameMock::read
            .some_call(matching!())
            .returns(Some("build-box\n".into())),
    );
    let settings = Settings::new(
        &blank_options(),
        Some("http://localhost:4023/"),
        Some("one-use"),
        &host,
    )
    .unwrap();
    assert_eq!(
        settings.endpoint.as_url().as_str(),
        "http://localhost:4023/"
    );
    assert_eq!(settings.code.expose(), "one-use");
    assert_eq!(settings.label, "build-box");
}

#[test]
fn connect_defaults_to_the_mokly_cloud_exchange() {
    let mut options = blank_options();
    options.name = Some("build-box".into());
    let mock = Unimock::new(());
    let settings = Settings::new(&options, None, Some("one-use"), &mock).unwrap();
    assert_eq!(
        settings.endpoint.as_url().as_str(),
        "https://api.mokly.ai/v1/connect/exchange"
    );
}

#[test]
fn connect_reports_the_first_invalid_setting() {
    let mut options = blank_options();
    let mock = Unimock::new(());
    for (endpoint, code, expected) in [
        (Some(""), None, Failure::ConnectEndpointRequired),
        (
            Some("http://remote.example"),
            None,
            Failure::ConnectEndpointInvalid,
        ),
        (
            Some("https://host.example"),
            None,
            Failure::ConnectCodeRequired,
        ),
        (
            Some("https://host.example"),
            Some(""),
            Failure::ConnectCodeRequired,
        ),
        (
            Some("https://host.example"),
            Some("x!"),
            Failure::ConnectCodeInvalid,
        ),
    ] {
        let failure = Settings::new(&options, endpoint, code, &mock).unwrap_err();
        assert_eq!(
            std::mem::discriminant(&failure),
            std::mem::discriminant(&expected)
        );
    }

    options.name = Some("\u{1b}\n".into());
    assert!(matches!(
        Settings::new(&options, Some("https://host.example"), Some("code"), &mock),
        Err(Failure::ConnectNameInvalid)
    ));
    options.name = None;
    let host = Unimock::new(HostNameMock::read.some_call(matching!()).returns(None));
    assert!(matches!(
        Settings::new(&options, Some("https://host.example"), Some("code"), &host),
        Err(Failure::ConnectHostName)
    ));
}

fn blank_options() -> Connect {
    Connect {
        endpoint: None,
        code: None,
        config: None,
        name: None,
    }
}
