//! The optional title key through the environment boundary.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock};
use crate::title_key::{TitleKey, read_title_key};

const KEY: &str = "sk-ant-api03-AbC_123-xyz~!";

fn title_key(value: Option<&str>) -> TitleKey {
    let environment = Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_TITLE_KEY"))
            .returns(value.map(str::to_owned)),
    );
    read_title_key(&environment)
}

/// A development API environment whose title key is `title_key`.
fn api(title_key: &'static str) -> EnvironmentConfig {
    EnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| {
                    match key {
                        "MKC_ENV" => Some("development"),
                        "MKC_DATABASE_URL" => Some("postgres://localhost/test"),
                        "MKC_APP_ORIGIN" => Some("http://localhost:8081"),
                        "MKC_API_ORIGIN" => Some("http://localhost:8080"),
                        "MKC_MAILER" => Some("log"),
                        "MKC_CATALOGUE_ORIGIN" => Some("http://localhost:8082"),
                        "MKC_CATALOGUE_SIGNING_KEY" => {
                            Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
                        }
                        "MKC_FILE_STORE" => Some("gcs"),
                        "MKC_GCS_BUCKET" => Some("test-bucket"),
                        "MKC_TITLE_KEY" => Some(title_key),
                        _ => None,
                    }
                    .map(str::to_owned)
                })),
        )),
    }
}

#[test]
fn an_absent_or_empty_title_key_is_off() {
    for value in [None, Some("")] {
        assert!(matches!(title_key(value), TitleKey::Off), "{value:?}");
    }
}

#[test]
fn a_key_of_one_to_4096_visible_ascii_characters_is_set_and_never_shown() {
    for value in ["k".to_owned(), KEY.to_owned(), "~".repeat(4_096)] {
        let setting = title_key(Some(&value));
        assert_eq!(format!("{setting:?}"), "Set(TitleSecret([redacted]))");
        let TitleKey::Set(key) = setting else {
            panic!("{value:?} is a key");
        };
        assert_eq!(key.expose(), value);
    }
}

#[test]
fn any_other_title_key_is_invalid() {
    for value in [
        "k".repeat(4_097),
        format!("{KEY} "),
        format!(" {KEY}"),
        format!("{KEY}\n"),
        "sk-ant-kéy".to_owned(),
        "\u{fffd}".to_owned(),
    ] {
        assert!(
            matches!(title_key(Some(&value)), TitleKey::Invalid),
            "{value:?}"
        );
    }
}

#[test]
fn the_api_settings_read_the_title_key_and_an_invalid_key_never_stops_them() {
    let TitleKey::Set(key) = api(KEY).load().unwrap().title_key else {
        panic!("the API settings carry a valid title key");
    };
    assert_eq!(key.expose(), KEY);
    assert!(matches!(
        api("not a key").load().unwrap().title_key,
        TitleKey::Invalid
    ));
}
