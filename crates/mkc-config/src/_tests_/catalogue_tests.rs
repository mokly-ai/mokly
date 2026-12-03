//! The catalogue reads its optional frame probe path without validating it.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::path::PathBuf;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::catalogue::CatalogueConfig;
use crate::settings::{EnvironmentConfig, EnvironmentMock};

fn config(probe: Option<&'static str>) -> EnvironmentConfig {
    config_in("production", probe)
}

fn config_in(environment: &'static str, probe: Option<&'static str>) -> EnvironmentConfig {
    EnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| match key {
                    "MKC_FRAME_PROBE_FILE" => probe.map(str::to_owned),
                    "MKC_ENV" => Some(environment.into()),
                    "MKC_DATABASE_URL" => Some("postgres://localhost/test".into()),
                    "MKC_APP_ORIGIN" => Some(if environment == "development" {
                        "http://localhost:8081".into()
                    } else {
                        "https://app.example.com".into()
                    }),
                    "MKC_CATALOGUE_ORIGIN" => Some(if environment == "development" {
                        "http://localhost:8082".into()
                    } else {
                        "https://catalogues.example.net".into()
                    }),
                    "MKC_CATALOGUE_SIGNING_KEY" => Some("a".repeat(64)),
                    "MKC_FILE_STORE" => Some("gcs".into()),
                    "MKC_GCS_BUCKET" => Some("test-bucket".into()),
                    _ => None,
                })),
        )),
    }
}

#[test]
fn frame_probe_path_is_optional_and_an_empty_value_is_absent() {
    for (value, expected) in [
        (None, None),
        (Some(""), None),
        (
            Some("/srv/frame-probe.js"),
            Some(PathBuf::from("/srv/frame-probe.js")),
        ),
    ] {
        assert_eq!(config(value).catalogue().unwrap().frame_probe, expected);
    }
}

#[test]
fn only_development_may_start_without_a_frame_probe() {
    for (environment, required) in [
        ("production", true),
        ("preview", true),
        ("development", false),
    ] {
        let settings = config_in(environment, None).catalogue().unwrap();
        assert_eq!(settings.frame_probe_required, required, "{environment}");
    }
}
