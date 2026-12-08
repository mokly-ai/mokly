//! The Mokly key as the hidden model login of the login store.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use runner_protocol::sensitive::SensitiveString;
use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginStore, ModelCredential};
use unimock::Unimock;
use url::Url;

use crate::model_gateway::login_store::PostgresLoginStore;

use super::support::key_ring;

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

#[tokio::test]
async fn the_store_serves_the_mokly_key_only_while_it_holds_one() {
    assert_eq!(
        mokly_login(Some("mokly-unit-key")).await,
        Some((("api key", "mokly-unit-key".into()), None, Agent::Claude))
    );
    assert_eq!(mokly_login(None).await, None);
}
