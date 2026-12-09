//! Kept grants, the GitHub App, and Git credential requests of the gateway tests.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, StatusCode, header};
use axum::response::Response;
use chrono::{DateTime, Utc};
use mkc_auth::runtime::{Runtime, RuntimeMock, SystemRuntime};
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_config::github::{GitHubSettings, WEB_ORIGIN};
use mkc_config::mokly_keys::MoklyKey;
use mkc_github_interface::user_tokens::UserTokens;
use mkc_store_interface::github_token::GitHubTokenWrite;
use mkc_store_interface::store::{Callback, Queries, Store};
use runner_protocol::credentials::TurnCredential;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::wire::Timestamp;
use runner_sidecar::logins::Tokens;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};
use url::Url;
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, Reader};
use crate::github_grant::{self, GrantBinding};
use crate::model_gateway::composition::{ModelGateway, MoklyCredits, compose};
use crate::model_gateway::github_logins::GitHubApp;
use crate::model_gateway::login_store::PostgresLoginStore;

use super::support::{API_ORIGIN, key_ring, materials};

/// The client ID of the fixture's GitHub App.
pub(super) const CLIENT_ID: &str = "Iv1.fixture";
/// The client secret of the fixture's GitHub App.
pub(super) const CLIENT_SECRET: &str = "fixture-client-secret";

/// The API's GitHub settings, with `web_origin` as `MKC_GITHUB_WEB_ORIGIN`.
pub(super) fn github_settings(web_origin: &str) -> GitHubSettings {
    GitHubSettings {
        app_id: 123,
        client_id: CLIENT_ID.into(),
        client_secret: CLIENT_SECRET.into(),
        app_slug: "mokly-test".into(),
        private_key: "unused-private-key".into(),
        webhook_secret: "unused-webhook-secret".into(),
        api_origin: web_origin.into(),
        web_origin: web_origin.into(),
    }
}

/// A replica whose GitHub logins refresh at the token endpoint of `web_origin`,
/// and whose Git credential route makes scoped tokens with `user_tokens`.
pub(super) fn github_replica(
    fixture: &Fixture,
    web_origin: &str,
    user_tokens: Option<Arc<dyn UserTokens>>,
) -> ModelGateway {
    compose(
        &materials(),
        key_ring(),
        fixture.store.clone(),
        Arc::new(SystemRuntime),
        API_ORIGIN,
        Some(&github_settings(web_origin)),
        user_tokens,
        MoklyCredits {
            key: MoklyKey::Off,
            entitlements: Arc::new(DatabaseEntitlements::default()),
        },
    )
    .unwrap()
}

/// A login store over `store` with GitHub's own App settings.
pub(super) fn login_store(store: Arc<dyn Store>, runtime: Arc<dyn Runtime>) -> PostgresLoginStore {
    let app = GitHubApp::new(&github_settings(WEB_ORIGIN)).unwrap();
    PostgresLoginStore::new(store, key_ring(), runtime, Some(app))
}

/// A clock that stays at `now`, with `holder` as the ID of each lease holder.
pub(super) fn holder_runtime(holder: Uuid, now: DateTime<Utc>) -> Arc<dyn Runtime> {
    Arc::new(
        Unimock::new((
            RuntimeMock::now.each_call(matching!()).returns(now),
            RuntimeMock::id.each_call(matching!()).returns(holder),
        ))
        .no_verify_in_drop(),
    )
}

/// The values of `tokens`, which have no debug output of their own.
pub(super) fn exposed(tokens: &Tokens) -> (&str, &str, i64) {
    (
        tokens.access_token.expose(),
        tokens.refresh_token.expose(),
        tokens.expires_at.as_millis(),
    )
}

/// Tokens whose access token expires at `expires_at`.
pub(super) fn tokens(access: &str, refresh: &str, expires_at: DateTime<Utc>) -> Tokens {
    Tokens {
        access_token: SensitiveString::new(access),
        refresh_token: SensitiveString::new(refresh),
        expires_at: Timestamp::from_millis(expires_at.timestamp_millis()).unwrap(),
    }
}

/// Keep `tokens` as the grant of `reader`, saved at `at`, as a sign-in does.
pub(super) fn keep_grant(
    fixture: &Fixture,
    reader: Reader,
    tokens: &Tokens,
    at: DateTime<Utc>,
) -> Uuid {
    let id = Uuid::now_v7();
    let user = reader.id();
    let mut keep = |queries: &mut dyn Queries| {
        let github_user = queries.user_github_identity(user)?.unwrap().github_user_id;
        let binding = GrantBinding {
            id,
            user,
            github_user,
        };
        let sealed = github_grant::seal(&key_ring(), binding, tokens).unwrap();
        queries.save_github_token(&GitHubTokenWrite {
            id,
            user_id: user,
            github_user_id: github_user,
            secret_key_id: sealed.key_id,
            secret: sealed.bytes,
            at,
        })
    };
    fixture.store.transaction(&mut Callback(&mut keep)).unwrap();
    id
}

/// The stored tokens of the grant `id`, or `None` when it is gone.
pub(super) fn stored_tokens(fixture: &Fixture, id: Uuid) -> Option<Tokens> {
    let mut stored = None;
    let mut read = |queries: &mut dyn Queries| {
        stored = queries.github_token(id)?;
        Ok(())
    };
    fixture.store.read(&mut Callback(&mut read)).unwrap();
    stored.map(|stored| github_grant::open(&key_ring(), &stored).unwrap())
}

/// The runner's Git credential request at `url`, with the turn token.
pub(super) fn git_request(url: &str, credential: &TurnCredential) -> Request<Body> {
    let url = Url::parse(url).unwrap();
    let token = credential.token.expose();
    Request::builder()
        .method(Method::POST)
        .uri(url.path())
        .header(header::AUTHORIZATION, format!("Bearer {token}"))
        .body(Body::empty())
        .unwrap()
}

/// The status, the cache rule and the JSON body of a gateway answer.
pub(super) async fn answer(response: Response) -> (StatusCode, Option<String>, Value) {
    let status = response.status();
    let cache = response
        .headers()
        .get(header::CACHE_CONTROL)
        .map(|value| value.to_str().unwrap().to_owned());
    let body = to_bytes(response.into_body(), 4096).await.unwrap();
    let body = if body.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&body).unwrap()
    };
    (status, cache, body)
}
