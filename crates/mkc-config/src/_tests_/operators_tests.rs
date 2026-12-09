//! The API reads its operator list from one optional setting.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock, Error};

/// A complete production environment with the given operator list.
fn config(operators: Option<&'static str>) -> EnvironmentConfig {
    EnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| match key {
                    "MKC_OPERATOR_EMAILS" => operators.map(str::to_owned),
                    "MKC_ENV" => Some("production".into()),
                    "MKC_DATABASE_URL" => Some("postgres://localhost/test".into()),
                    "MKC_APP_ORIGIN" => Some("https://app.example.com".into()),
                    "MKC_API_ORIGIN" => Some("https://api.example.com".into()),
                    "MKC_CATALOGUE_ORIGIN" => Some("https://catalogues.example.net".into()),
                    "MKC_CATALOGUE_SIGNING_KEY" => Some("a".repeat(64)),
                    "MKC_FILE_STORE" => Some("gcs".into()),
                    "MKC_GCS_BUCKET" => Some("test-bucket".into()),
                    "MKC_MAILER" => Some("postmark".into()),
                    "MKC_SITE_ORIGIN" => Some("https://site.example.com".into()),
                    "POSTMARK_FROM" | "POSTMARK_SERVER_TOKEN" => Some("test-mail".into()),
                    _ => None,
                })),
        )),
    }
}

#[test]
fn listed_emails_become_the_normalized_operator_list() {
    let operators = config(Some(" Operator@Example.com ,second@example.com"))
        .load()
        .unwrap()
        .operators;
    assert!(operators.contains("operator@example.com"));
    assert!(operators.contains("second@example.com"));
    assert!(!operators.contains("other@example.com"));
}

#[test]
fn an_absent_or_empty_list_names_no_operator() {
    for value in [None, Some(""), Some(" ")] {
        let settings = config(value).load();
        assert!(
            settings.is_ok_and(|settings| !settings.operators.contains("operator@example.com")),
            "{value:?}"
        );
    }
}

#[test]
fn a_malformed_entry_stops_startup_with_an_error_that_names_only_the_key() {
    for value in ["operator", "operator@example.com,,second@example.com"] {
        assert!(
            matches!(
                config(Some(value)).load().err(),
                Some(Error::Invalid("MKC_OPERATOR_EMAILS"))
            ),
            "{value:?}"
        );
    }
}
