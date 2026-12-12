//! The Mokly key as the hidden model login of the login store, and the
//! `MKC_ANTHROPIC_API_KEY` setting at the composition of the gateway and of
//! the whole API.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use mkc_config::mokly_keys::{MoklyKey, read_mokly_key};
use mkc_config::settings::EnvironmentMock;
use mokly_test_support::capture::Trace;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginStore, ModelCredential};
use tracing::Level;
use unimock::{MockFn, Unimock, matching};
use url::Url;

use crate::agent_logins::tests::sealing_keys;
use crate::agent_sessions::tests::support::Fixture;
use crate::model_gateway::composition::{MoklyCredits, compose};
use crate::model_gateway::login_store::PostgresLoginStore;

use super::capture::{fields, logged};
use super::support::{API_ORIGIN, key_ring, materials};

/// The kind and the secret of a credential.
fn credential(credential: ModelCredential) -> (&'static str, String) {
    match credential {
        ModelCredential::ApiKey(key) => ("api key", key.expose().to_owned()),
        ModelCredential::FixedToken(token) => ("fixed token", token.expose().to_owned()),
        ModelCredential::OAuth { .. } => ("oauth", String::new()),
    }
}

/// The Mokly login of a store that holds `key`, read with no store call.
async fn mokly_login(key: Option<&str>) -> Option<((&'static str, String), Option<Url>, Agent)> {
    let logins = PostgresLoginStore::new(
        Arc::new(Unimock::new(())),
        key_ring(),
        Arc::new(Unimock::new(())),
        None,
    )
    .with_mokly_key(key.map(SensitiveString::new));
    let login = logins.model_login("mokly-claude").await.unwrap()?;
    Some((credential(login.credential), login.upstream, login.agent))
}

/// The `MKC_ANTHROPIC_API_KEY` setting of `value`, read as the API reads it.
fn setting(value: Option<&str>) -> MoklyKey {
    read_mokly_key(&Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_ANTHROPIC_API_KEY"))
            .returns(value.map(str::to_owned)),
    ))
}

/// Compose a gateway with `value` as `MKC_ANTHROPIC_API_KEY`, with no store
/// call. Return whether its issuer serves Mokly credits, and the capture of
/// the composition's log events.
fn composed(value: Option<&str>) -> (bool, Trace) {
    let credits = MoklyCredits {
        key: setting(value),
        entitlements: Arc::new(Unimock::new(())),
    };
    let store = Arc::new(Unimock::new(()));
    let runtime = Arc::new(Unimock::new(()));
    let trace = Trace::default();
    let gateway = trace.in_scope(|| {
        compose(
            &materials(),
            key_ring(),
            store,
            runtime,
            API_ORIGIN,
            None,
            None,
            credits,
        )
        .unwrap()
    });
    (gateway.issuer.mokly_credits(), trace)
}

#[tokio::test]
async fn the_store_serves_the_mokly_key_only_while_it_holds_one() {
    assert_eq!(
        mokly_login(Some("mokly-unit-key")).await,
        Some((("api key", "mokly-unit-key".into()), None, Agent::Claude))
    );
    assert_eq!(mokly_login(None).await, None);
}

#[tokio::test]
async fn an_invalid_mokly_key_composes_a_gateway_without_mokly_credits_and_logs_the_alert_line() {
    let cases = [
        (
            Some("sk-ant key"),
            false,
            vec![(
                Level::ERROR,
                fields(&[
                    ("message", "mokly key refused"),
                    ("refusal", r#""invalid""#),
                ]),
            )],
        ),
        (
            None,
            false,
            vec![(
                Level::INFO,
                fields(&[(
                    "message",
                    "Mokly credits are off: MKC_ANTHROPIC_API_KEY is not set",
                )]),
            )],
        ),
        (Some("mokly-unit-key"), true, vec![]),
    ];
    for (value, served, expected) in cases {
        let (mokly_credits, trace) = composed(value);

        assert_eq!(mokly_credits, served, "{value:?}");
        let events: Vec<_> = trace
            .events()
            .into_iter()
            .map(|event| (event.level, event.fields))
            .collect();
        assert_eq!(events, expected, "{value:?}");
        assert!(
            value.is_none_or(|value| !logged(&trace, value)),
            "{value:?}"
        );
    }
}

#[tokio::test]
async fn the_composed_api_serves_mokly_credits_with_the_key_of_its_settings() {
    let keys = sealing_keys(&materials());
    let Some(fixture) = Fixture::with_mokly_key(keys, setting(Some("mokly-unit-key"))) else {
        return;
    };

    assert!(
        fixture
            .model_gateway
            .as_ref()
            .unwrap()
            .issuer
            .mokly_credits()
    );
}
