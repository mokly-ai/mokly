//! Mokly's Anthropic API key loaded through the environment boundary.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::mokly_keys::MoklyKey;
use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock};

/// Load the API settings of a preview deployment with `key` as the setting.
///
/// The load must succeed: no value of the key stops the API.
fn load(key: Option<String>) -> MoklyKey {
    let environment = Unimock::new(EnvironmentMock::get.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, name| match name {
            "MKC_ANTHROPIC_API_KEY" => key.clone(),
            "MKC_ENV" => Some("preview".to_owned()),
            "MKC_API_ORIGIN" => Some("https://api.example.com".to_owned()),
            "MKC_APP_ORIGIN" => Some("https://app.example.com".to_owned()),
            "MKC_DATABASE_URL" => Some("postgres://localhost/test".to_owned()),
            "MKC_MAILER" => Some("log".to_owned()),
            "MKC_CATALOGUE_ORIGIN" => Some("https://catalogues.example.net".to_owned()),
            "MKC_CATALOGUE_SIGNING_KEY" => Some("a".repeat(64)),
            "MKC_FILE_STORE" => Some("gcs".to_owned()),
            "MKC_GCS_BUCKET" => Some("test-bucket".to_owned()),
            _ => None,
        }),
    ));
    EnvironmentConfig {
        environment: Arc::new(environment),
    }
    .load()
    .unwrap()
    .mokly_claude_key
}

#[test]
fn absence_and_empty_input_configure_no_key() {
    for value in [None, Some(String::new())] {
        assert!(matches!(load(value.clone()), MoklyKey::Off), "{value:?}");
    }
}

#[test]
fn a_key_of_1_to_4096_visible_ascii_characters_is_kept_whole_and_never_shown() {
    for value in [
        "!".to_owned(),
        "sk-ant-api03-Az09_~".to_owned(),
        "k".repeat(4096),
    ] {
        let setting = load(Some(value.clone()));
        assert_eq!(format!("{setting:?}"), "Set(MoklySecret([redacted]))");
        let MoklyKey::Set(secret) = setting else {
            panic!("{value:?} is a key");
        };
        assert_eq!(secret.into_secret(), value);
    }
}

#[test]
fn any_other_key_is_invalid_and_never_stops_the_api() {
    for value in [
        "sk-ant key".to_owned(),
        "sk-ant-key\n".to_owned(),
        "sk-ant-\u{7f}".to_owned(),
        "sk-ant-\u{e9}".to_owned(),
        "\u{fffd}".to_owned(),
        "k".repeat(4097),
    ] {
        assert!(
            matches!(load(Some(value.clone())), MoklyKey::Invalid),
            "{value:?}"
        );
    }
}
