//! Mokly's Anthropic API key loaded through the environment boundary.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::mokly_keys::MoklyKey;
use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock, Error, Result};

/// Load the API settings of a preview deployment with `key` as the setting.
fn load(key: Option<String>) -> Result<Option<String>> {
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
    let settings = EnvironmentConfig {
        environment: Arc::new(environment),
    }
    .load()?;
    Ok(settings.mokly_claude_key.map(MoklyKey::into_secret))
}

#[test]
fn absence_and_empty_input_configure_no_key() {
    for value in [None, Some(String::new())] {
        assert_eq!(load(value.clone()).unwrap(), None, "{value:?}");
    }
}

#[test]
fn a_key_of_1_to_4096_visible_ascii_characters_is_kept_whole() {
    for value in [
        "!".to_owned(),
        "sk-ant-api03-Az09_~".to_owned(),
        "k".repeat(4096),
    ] {
        assert_eq!(load(Some(value.clone())).unwrap(), Some(value));
    }
}

#[test]
fn an_invalid_key_fails_with_only_the_setting_name() {
    for value in [
        "sk-ant key".to_owned(),
        "sk-ant-key\n".to_owned(),
        "sk-ant-\u{7f}".to_owned(),
        "sk-ant-\u{e9}".to_owned(),
        "\u{fffd}".to_owned(),
        "k".repeat(4097),
    ] {
        let Err(error) = load(Some(value.clone())) else {
            panic!("invalid key accepted: {value:?}");
        };
        assert!(
            matches!(error, Error::Invalid("MKC_ANTHROPIC_API_KEY")),
            "{value:?}"
        );
        assert!(!format!("{error:?} {error}").contains(&value), "{value:?}");
    }
}
