//! Defaults and validation of the connect listener settings.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock, Error};

fn config(address: Option<&'static str>, cap: Option<&'static str>) -> EnvironmentConfig {
    EnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| match key {
                    "MKC_ENV" => Some("development".into()),
                    "MKC_DATABASE_URL" => Some("postgres://localhost/test".into()),
                    "MKC_APP_ORIGIN" => Some("http://localhost:8081".into()),
                    "MKC_API_ORIGIN" => Some("http://localhost:8080".into()),
                    "MKC_MAILER" => Some("log".into()),
                    "MKC_CATALOGUE_ORIGIN" => Some("http://localhost:8082".into()),
                    "MKC_CATALOGUE_SIGNING_KEY" => Some("a".repeat(64)),
                    "MKC_FILE_STORE" => Some("gcs".into()),
                    "MKC_GCS_BUCKET" => Some("test-bucket".into()),
                    "MKC_CONNECT_INTERNAL_ADDRESS" => address.map(str::to_owned),
                    "MKC_CONNECT_LINKS_PER_PROCESS" => cap.map(str::to_owned),
                    _ => None,
                })),
        )),
    }
}

#[test]
fn connect_address_defaults_to_ephemeral_loopback_and_requires_a_specific_socket() {
    let defaults = config(None, None).load().unwrap();
    assert_eq!(defaults.connect.internal_address.to_string(), "127.0.0.1:0");
    for value in ["10.24.1.2:8090", "[::1]:0"] {
        let settings = config(Some(value), None).load().unwrap();
        assert_eq!(settings.connect.internal_address.to_string(), value);
    }
    for value in [
        "",
        "127.0.0.1",
        "localhost:8090",
        "0.0.0.0:8090",
        "[::]:8090",
    ] {
        assert!(
            matches!(
                config(Some(value), None).load(),
                Err(Error::Invalid("MKC_CONNECT_INTERNAL_ADDRESS"))
            ),
            "accepted {value:?}"
        );
    }
}

#[test]
fn connect_cap_defaults_to_fourteen_and_accepts_integers_from_one_to_4096() {
    let defaults = config(None, None).load().unwrap();
    assert_eq!(defaults.connect.links_per_process, 14);
    for (value, expected) in [("1", 1), ("4096", 4096)] {
        let settings = config(None, Some(value)).load().unwrap();
        assert_eq!(settings.connect.links_per_process, expected);
    }
    for value in ["", "0", "-1", "4097", "2.5", "many"] {
        assert!(
            matches!(
                config(None, Some(value)).load(),
                Err(Error::Invalid("MKC_CONNECT_LINKS_PER_PROCESS"))
            ),
            "accepted {value:?}"
        );
    }
}
