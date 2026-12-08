//! The API with a fake of GitHub's user-token calls, and the requests, rows
//! and grants of the Git credential route tests.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderName, Method, Request, StatusCode, header};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_config::github::GitHubSettings;
use mkc_config::secret_keys::{SecretKey, read_secret_keys};
use mkc_config::settings::EnvironmentMock;
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{Result, Revocation, ScopedToken, TokenScope, UserTokens};
use mkc_store_interface::github_token::GitHubTokenRotation;
use mkc_store_interface::store::{Callback, Queries};
use runner_protocol::credentials::TurnCredential;
use runner_sidecar::token::Claims;
use serde_json::{Value, json};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};
use url::Url;
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, NOW, Reader};
use crate::error;
use crate::github_grant::{self, GrantBinding};
use crate::github_providers::{GitHubProviderFactory, GitHubProviders};

use super::grants::{answer, github_settings, tokens};
use super::support::{key_ring, materials, served};

/// The account and the repository of the seeded project's installation.
pub(super) const SCOPE: TokenScope = TokenScope {
    target_id: 42,
    repository_id: 43,
};

/// The fixed time of the API's clock.
pub(super) fn api_now() -> DateTime<Utc> {
    NOW.parse().unwrap()
}

/// GitHub's user-token calls, which record each call and answer each scoped
/// call by its number, from 1.
pub(super) struct FakeGitHub {
    answer: fn(usize) -> Result<ScopedToken>,
    scoped: Mutex<Vec<(String, TokenScope)>>,
    revoked: Mutex<Vec<String>>,
}

impl FakeGitHub {
    pub(super) fn new(answer: fn(usize) -> Result<ScopedToken>) -> Arc<Self> {
        Arc::new(Self {
            answer,
            scoped: Mutex::new(Vec::new()),
            revoked: Mutex::new(Vec::new()),
        })
    }

    /// The user token and the scope of each scoped call, in order.
    pub(super) fn scoped_calls(&self) -> Vec<(String, TokenScope)> {
        self.scoped.lock().unwrap().clone()
    }

    /// The tokens of each revoke, in order.
    pub(super) fn revoked(&self) -> Vec<String> {
        self.revoked.lock().unwrap().clone()
    }
}

impl UserTokens for FakeGitHub {
    fn scoped(&self, user_token: &Secret, scope: TokenScope) -> Result<ScopedToken> {
        let mut calls = self.scoped.lock().unwrap();
        calls.push((user_token.expose().to_owned(), scope));
        (self.answer)(calls.len())
    }

    fn revoke(&self, token: &Secret) -> Result<Revocation> {
        self.revoked.lock().unwrap().push(token.expose().to_owned());
        Ok(Revocation::Revoked)
    }
}

/// The scoped token `ghs_scoped_{call}`, which expires `seconds` after the
/// API's clock.
pub(super) fn scoped_in(call: usize, seconds: i64) -> Result<ScopedToken> {
    Ok(ScopedToken {
        token: Secret::new(format!("ghs_scoped_{call}")),
        expires_at: Some(api_now() + TimeDelta::seconds(seconds)),
    })
}

/// The scoped token `ghs_scoped_{call}`, which expires 8 hours after the
/// API's clock.
pub(super) fn scoped(call: usize) -> Result<ScopedToken> {
    scoped_in(call, 8 * 3600)
}

/// GitHub providers whose only working provider is the fake's user-token calls.
struct FakeProviders(Arc<FakeGitHub>);

impl GitHubProviderFactory for FakeProviders {
    fn create(&self, _: &GitHubSettings, _: &str) -> error::Result<GitHubProviders> {
        Ok(GitHubProviders {
            identities: Arc::new(Unimock::new(())),
            repositories: Arc::new(Unimock::new(())),
            pull_requests: Arc::new(Unimock::new(())),
            user_pull_requests: Arc::new(Unimock::new(())),
            checks: Arc::new(Unimock::new(())),
            tokens: Arc::new(Unimock::new(())),
            verifier: Arc::new(Unimock::new(())),
            user_tokens: self.0.clone(),
        })
    }
}

/// The keys of `MKC_SECRET_KEYS` of the gateway tests, as settings.
fn secret_keys() -> Vec<SecretKey> {
    let configuration = materials()
        .iter()
        .map(|(id, material)| format!("{id}:{}", URL_SAFE_NO_PAD.encode(material)))
        .collect::<Vec<_>>()
        .join(",");
    let environment = Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_SECRET_KEYS"))
            .returns(Some(configuration)),
    );
    read_secret_keys(&environment).unwrap()
}

/// The API with the gateway's keys, `fake` as GitHub's user-token calls, and
/// GitHub settings whose token URL is on `web_origin`.
pub(super) fn credential_fixture(fake: &Arc<FakeGitHub>, web_origin: &str) -> Option<Fixture> {
    Fixture::with_github(
        Arc::new(FakeProviders(fake.clone())),
        github_settings(web_origin),
        secret_keys(),
    )
}

/// The answer of the API's router to a Git request at `url`, with the
/// `Authorization` header `authorization`.
pub(super) async fn ask_at(
    fixture: &Fixture,
    url: &str,
    authorization: Option<String>,
) -> (StatusCode, Option<String>, Value) {
    let headers = authorization
        .map(|value| (header::AUTHORIZATION, value))
        .into_iter()
        .collect();
    ask_with(fixture, url, headers).await
}

/// The answer of the API's router to a Git request at `url` with `headers`.
pub(super) async fn ask_with(
    fixture: &Fixture,
    url: &str,
    headers: Vec<(HeaderName, String)>,
) -> (StatusCode, Option<String>, Value) {
    let mut request = Request::builder()
        .method(Method::POST)
        .uri(Url::parse(url).unwrap().path());
    for (name, value) in headers {
        request = request.header(name, value);
    }
    let request = request.body(Body::empty()).unwrap();
    answer(fixture.router.clone().oneshot(request).await.unwrap()).await
}

/// The answer of the API's router to a Git request with `credential`.
pub(super) async fn ask(
    fixture: &Fixture,
    credential: &TurnCredential,
) -> (StatusCode, Option<String>, Value) {
    let url = credential.git_credential_url.as_deref().unwrap();
    let bearer = format!("Bearer {}", credential.token.expose());
    ask_at(fixture, url, Some(bearer)).await
}

/// The 200 answer with `token`.
pub(super) fn granted(token: &str) -> (StatusCode, Option<String>, Value) {
    (
        StatusCode::OK,
        Some("no-store".into()),
        json!({"token": token}),
    )
}

/// The refusal of a token that names no running turn.
pub(super) fn turn_token_invalid() -> (StatusCode, Option<String>, Value) {
    let body = json!({"type": "error", "error": {
        "type": "authentication_error",
        "code": "turn_token_invalid",
        "message": "The turn token is invalid."
    }});
    (StatusCode::UNAUTHORIZED, None, body)
}

/// The refusal of a turn that gets no token.
pub(super) fn login_unavailable() -> (StatusCode, Option<String>, Value) {
    let body = json!({"type": "error", "error": {
        "type": "permission_error",
        "code": "login_unavailable",
        "message": "The login is unavailable."
    }});
    (StatusCode::FORBIDDEN, None, body)
}

/// Whether each scoped token row of `turn` is retired, and its close reason,
/// oldest first.
pub(super) fn rows(fixture: &Fixture, turn: Uuid) -> Vec<(bool, Option<String>)> {
    agent_turn_github_tokens::table
        .filter(agent_turn_github_tokens::turn_id.eq(turn))
        .order(agent_turn_github_tokens::id)
        .select((
            agent_turn_github_tokens::retired_at.is_not_null(),
            agent_turn_github_tokens::close_reason,
        ))
        .load(&mut fixture.connection())
        .unwrap()
}

/// Rotate the kept grant `grant` of `reader` to the access token `access`, as
/// a refresh by any replica does.
pub(super) fn rotate_grant(fixture: &Fixture, reader: Reader, grant: Uuid, access: &str) {
    let user = reader.id();
    let fresh = tokens(access, "ghr_rotated", Utc::now() + TimeDelta::hours(8));
    let mut rotate = |queries: &mut dyn Queries| {
        let github_user = queries.user_github_identity(user)?.unwrap().github_user_id;
        let binding = GrantBinding {
            id: grant,
            user,
            github_user,
        };
        let sealed = github_grant::seal(&key_ring(), binding, &fresh).unwrap();
        queries.rotate_github_token(&GitHubTokenRotation {
            id: grant,
            secret_key_id: sealed.key_id,
            secret: sealed.bytes,
            at: Utc::now(),
        })?;
        Ok(())
    };
    fixture
        .store
        .transaction(&mut Callback(&mut rotate))
        .unwrap();
}

/// The claims of `credential`'s turn token.
pub(super) fn claims(credential: &TurnCredential) -> Claims {
    let claims = credential.token.expose().split('.').nth(1).unwrap();
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(claims).unwrap()).unwrap()
}

/// The routes under `/gateway` with the embedded gateway alone, as the API
/// served them before its own Git credential route.
pub(super) fn gateway_alone(fixture: &Fixture) -> Router {
    Router::new().nest("/gateway", served(fixture).gateway.router())
}
