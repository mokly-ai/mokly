//! The Postgres fixture, the logins, and the turns of the gateway tests.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use async_trait::async_trait;
use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, StatusCode, header};
use axum::response::Response;
use chrono::{DateTime, Utc};
use mkc_auth::runtime::SystemRuntime;
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_config::mokly_keys::MoklyKey;
use mkc_domain::values::SessionAgent;
use mkc_github_interface::user_tokens::UserTokens;
use mkc_store_interface::agent_logins::{AgentLogin, AgentLoginOwner, TurnLogin};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::store::Callback;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::sensitive::SensitiveString;
use runner_sidecar::logins::{
    GitHubLogin, LoginId, LoginRefusal, LoginStore, LoginStoreError, ModelLogin, TokenLock,
};
use runner_sidecar::revocation::Client;
use serde_json::{Value, json};
use url::Url;
use uuid::Uuid;

use crate::agent_logins::tests::{ACCOUNT, fixture_with_materials, item, put};
use crate::agent_sessions::tests::fixture_records::seed_sandbox;
use crate::agent_sessions::tests::support::{Fixture, PROJECT, Reader};
use crate::model_gateway::composition::{
    ModelGateway, MoklyCredits, RouteParts, assemble, compose,
};
use crate::model_gateway::issuer::{IssueTurn, TurnCredentialIssuer};
use crate::model_gateway::login_store::PostgresLoginStore;
use crate::secret_sealing::KeyRing;

use super::grants::login_store;

/// The API origin of the fixture's settings.
pub(super) const API_ORIGIN: &str = "https://api.mokly.example";
/// Mokly's Anthropic API key of the replica with a local provider.
pub(super) const MOKLY_KEY: &str = "mokly-test-key";
/// The body of each model request of the fixture: a Claude message whose
/// largest cost is about 5 US cents.
pub(super) const MODEL_BODY: &str = r#"{"model":"claude-sonnet-5-5","max_tokens":1000,"messages":[{"role":"user","content":"Edit the header."}]}"#;

/// The keys of `MKC_SECRET_KEYS` of the serving API, in their order.
pub(super) fn materials() -> Vec<(String, [u8; 32])> {
    vec![
        ("first".into(), [1; 32]),
        ("second".into(), [2; 32]),
        ("third".into(), [3; 32]),
    ]
}

pub(super) fn key_ring() -> Arc<KeyRing> {
    Arc::new(KeyRing::new(materials()).unwrap().unwrap())
}

/// The API, with login keys and loopback endpoints, over a scratch schema.
pub(super) fn gateway_fixture() -> Option<Fixture> {
    fixture_with_materials(&materials(), true)
}

/// The gateway that the fixture's API composed.
pub(super) fn served(fixture: &Fixture) -> &ModelGateway {
    fixture.model_gateway.as_deref().unwrap()
}

/// Another API replica over the same database, with the keys in `order`.
pub(super) fn replica(fixture: &Fixture, order: [usize; 3]) -> ModelGateway {
    let materials = materials();
    let parts = order.map(|index| materials[index].clone());
    let runtime = Arc::new(SystemRuntime);
    let credits = MoklyCredits {
        key: MoklyKey::Off,
        entitlements: Arc::new(DatabaseEntitlements::default()),
    };
    compose(
        &parts,
        key_ring(),
        fixture.store.clone(),
        runtime,
        API_ORIGIN,
        None,
        None,
        credits,
    )
    .unwrap()
}

/// A replica with the Mokly key and GitHub's own App settings whose provider
/// is the local upstream, for logins with no upstream, and whose Git
/// credential route makes scoped tokens with `user_tokens`.
pub(super) fn local_provider(
    fixture: &Fixture,
    upstream: &str,
    user_tokens: Option<Arc<dyn UserTokens>>,
) -> ModelGateway {
    let runtime = Arc::new(SystemRuntime);
    let logins = login_store(fixture.store.clone(), runtime.clone())
        .with_mokly_key(Some(SensitiveString::new(MOKLY_KEY)));
    let mokly_credits = logins.holds_mokly_key();
    let provider = Url::parse(upstream).unwrap();
    let logins = Arc::new(LocalProvider { logins, provider });
    let route = RouteParts {
        keys: key_ring(),
        user_tokens,
    };
    assemble(
        &materials(),
        logins,
        fixture.store.clone(),
        runtime,
        API_ORIGIN,
        mokly_credits,
        Arc::new(DatabaseEntitlements::default()),
        route,
    )
    .unwrap()
}

/// The Postgres login store, with the local upstream in place of the provider.
struct LocalProvider {
    logins: PostgresLoginStore,
    provider: Url,
}

#[async_trait]
impl LoginStore for LocalProvider {
    async fn model_login(&self, id: &str) -> Result<Option<ModelLogin>, LoginStoreError> {
        let login = self.logins.model_login(id).await?;
        Ok(login.map(|login| ModelLogin {
            upstream: login.upstream.or_else(|| Some(self.provider.clone())),
            ..login
        }))
    }

    async fn github_login(&self, id: &str) -> Result<Option<GitHubLogin>, LoginStoreError> {
        self.logins.github_login(id).await
    }

    async fn lock_tokens(&self, id: &LoginId) -> Result<Box<dyn TokenLock>, LoginStoreError> {
        self.logins.lock_tokens(id).await
    }

    async fn login_refused(
        &self,
        id: &LoginId,
        refusal: LoginRefusal,
    ) -> Result<(), LoginStoreError> {
        self.logins.login_refused(id, refusal).await
    }
}

/// The body of an own endpoint at `origin`, with a fixed key.
pub(super) fn endpoint(origin: &str) -> Value {
    json!({"kind": "endpoint", "url": format!("{origin}/anthropic"), "apiKey": "endpoint-key"})
}

/// Connect the owner's personal login through the login route, and read it.
pub(super) async fn connect(fixture: &Fixture, body: &Value) -> AgentLogin {
    fixture
        .response(put(Reader::Owner, &item(ACCOUNT), body), 200)
        .await;
    let mut login = None;
    fixture
        .store
        .read(&mut Callback(&mut |queries| {
            let owner = AgentLoginOwner::User(Reader::Owner.id());
            login = queries.agent_login(owner, SessionAgent::Claude)?;
            Ok(())
        }))
        .unwrap();
    login.unwrap()
}

/// Start a turn of the owner on the personal `login` now in a new session,
/// with the issuer's credential.
pub(super) fn start_turn(
    fixture: &Fixture,
    issuer: &dyn TurnCredentialIssuer,
    login: AgentLogin,
) -> (Uuid, TurnCredential) {
    start_turn_by(fixture, issuer, Reader::Owner, TurnLogin::Personal(login))
}

/// Start a turn of `starter` on `login` now in a new session, with the
/// issuer's credential.
pub(super) fn start_turn_by(
    fixture: &Fixture,
    issuer: &dyn TurnCredentialIssuer,
    starter: Reader,
    login: TurnLogin,
) -> (Uuid, TurnCredential) {
    start_turn_at(fixture, issuer, starter, login, Utc::now())
}

/// Start a turn of `starter` on `login` at `started_at` in a new session,
/// with the issuer's credential.
pub(super) fn start_turn_at(
    fixture: &Fixture,
    issuer: &dyn TurnCredentialIssuer,
    starter: Reader,
    login: TurnLogin,
    started_at: DateTime<Utc>,
) -> (Uuid, TurnCredential) {
    let session = Uuid::now_v7();
    let branch = Uuid::now_v7();
    let turn = Uuid::now_v7();
    let actor = SessionActor {
        id: starter.id(),
        name: starter.name().into(),
    };
    let mut credential = None;
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_agent_branch(&AgentBranch {
                id: branch,
                project_id: PROJECT,
                name: format!("starter/{}", session.simple()),
                start_branch: "main".into(),
                creator: actor.clone(),
                created_at: started_at,
            })?;
            queries.insert_agent_session(&SessionStart {
                id: session,
                project_id: PROJECT,
                agent_branch_id: branch,
                agent: SessionAgent::Claude,
                starter: actor.clone(),
                created_at: started_at,
            })?;
            seed_sandbox(queries, branch, session, started_at)?;
            credential = Some(issuer.issue(
                queries,
                &IssueTurn {
                    id: turn,
                    session_id: session,
                    sandbox_id: session,
                    starter: starter.id(),
                    model: Default::default(),
                    effort: Default::default(),
                    started_at,
                    login,
                },
                &mut |_, _| Ok(()),
            )?);
            Ok(())
        }))
        .unwrap();
    (turn, credential.unwrap())
}

/// A Claude Code model request at the issued model base, with the turn token.
pub(super) fn model_request(credential: &TurnCredential) -> Request<Body> {
    let base = Url::parse(&credential.gateway_url).unwrap();
    let request = Request::builder()
        .method(Method::POST)
        .uri(format!("{}/v1/messages", base.path()))
        .header("anthropic-beta", "claude-code-20250219")
        .header(header::USER_AGENT, "claude-cli/1")
        .header(header::CONTENT_TYPE, "application/json");
    let token = credential.token.expose();
    let request = match credential.login_kind {
        LoginKind::Token => request.header(header::AUTHORIZATION, format!("Bearer {token}")),
        LoginKind::ApiKey => request.header("x-api-key", token),
    };
    request.body(Body::from(MODEL_BODY)).unwrap()
}

/// The runner's revoke call of the turn token, at the URL that the runner
/// derives from the issued model base.
pub(super) fn revoke_request(credential: &TurnCredential) -> Request<Body> {
    let url = Client::revocation_url(&credential.gateway_url).unwrap();
    let token = credential.token.expose();
    Request::builder()
        .method(Method::POST)
        .uri(url.path())
        .header(header::AUTHORIZATION, format!("Bearer {token}"))
        .body(Body::empty())
        .unwrap()
}

/// Assert the gateway's refusal of a turn token that cannot start a request.
pub(super) async fn assert_invalid_turn(response: Response) {
    assert_refusal(response, StatusCode::UNAUTHORIZED, "turn_token_invalid").await;
}

/// Assert a gateway refusal with `status` and the error code `code`.
pub(super) async fn assert_refusal(response: Response, status: StatusCode, code: &str) {
    assert_eq!(response.status(), status);
    let body = to_bytes(response.into_body(), 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body["error"]["code"], code);
}
