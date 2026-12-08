//! Compose the gateway with its Postgres stores, its usage sink, its request
//! hooks, the turn issuer, and the source of the members' GitHub tokens.

use std::sync::Arc;

use axum::Router;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_store_interface::store::Store;
use runner_sidecar::hooks::RequestHooks;
use runner_sidecar::logins::LoginStore;
use runner_sidecar::{Gateway, GatewaySettings};

use crate::error::{ApiErrorResultExt, Result};
use crate::github_token_source::GitHubTokenSource;
use crate::secret_sealing::KeyRing;

use super::credit_hooks::MoklyCreditHooks;
use super::github_logins::GitHubApp;
use super::issuer::{TurnCredentialIssuer, TurnIssuer};
use super::keys::derive_keys;
use super::login_store::PostgresLoginStore;
use super::mokly_keys::served_key;
use super::revocation_store::PostgresRevocationStore;
use super::token_source::GatewayTokenSource;
use super::usage_sink::MoklyUsageSink;

/// The path under which the API serves the gateway routes.
const GATEWAY_PATH: &str = "/gateway";
/// The gateway's model base for Claude, which a turn credential names.
const CLAUDE_MODEL_PATH: &str = "/v1/model/claude";
/// The gateway's Git credential route, which a turn credential can name.
const GIT_CREDENTIAL_PATH: &str = "/v1/git/credential";

/// The composed model gateway, the issuer of turn credentials, and the source
/// of the members' GitHub tokens.
pub(crate) struct ModelGateway {
    /// The gateway that every replica of its router shares.
    pub(crate) gateway: Arc<Gateway>,
    /// The issuer that signs the credential of each new turn.
    #[cfg_attr(
        not(test),
        expect(dead_code, reason = "No production path starts a turn yet.")
    )]
    pub(crate) issuer: Arc<dyn TurnCredentialIssuer>,
    /// The source of a fresh token of a member's kept grant, which the gateway
    /// refreshes under the grant's rotation right.
    pub(crate) github_tokens: Arc<dyn GitHubTokenSource>,
}

impl ModelGateway {
    /// The gateway routes under `/gateway`, without the layers of the REST routes.
    pub(crate) fn router(&self) -> Router {
        Router::new().nest(GATEWAY_PATH, self.gateway.router())
    }
}

/// What the gateway needs to serve and charge Mokly credits.
pub(crate) struct MoklyCredits {
    /// The `MKC_ANTHROPIC_API_KEY` setting. Only a set key serves Mokly credits.
    pub(crate) key: MoklyKey,
    /// The policy that holds, checks and charges the Mokly credits of each
    /// turn.
    pub(crate) entitlements: Arc<dyn Entitlements>,
}

/// Compose the gateway over the logins and grants that `key_ring` sealed and
/// the turn rows.
///
/// `key_parts` is the key list of `MKC_SECRET_KEYS`, in its order. Without
/// `github`, the API's GitHub settings, the gateway holds no GitHub login.
/// The Mokly key setting logs one line here, as `served_key` says.
pub(crate) fn compose(
    key_parts: &[(String, [u8; 32])],
    key_ring: Arc<KeyRing>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    api_origin: &str,
    github: Option<&GitHubSettings>,
    credits: MoklyCredits,
) -> Result<ModelGateway> {
    let github = github
        .map(GitHubApp::new)
        .transpose()
        .context("read the GitHub token URL")?;
    let MoklyCredits { key, entitlements } = credits;
    let logins = PostgresLoginStore::new(store.clone(), key_ring, runtime.clone(), github)
        .with_mokly_key(served_key(key));
    let mokly_credits = logins.holds_mokly_key();
    assemble(
        key_parts,
        Arc::new(logins),
        store,
        runtime,
        api_origin,
        mokly_credits,
        entitlements,
    )
}

/// Compose the gateway with the given login store.
///
/// `mokly_credits` says whether `logins` holds a Mokly key, and
/// `entitlements` holds, checks and charges the Mokly credits of each turn.
/// Only a gateway that holds a Mokly key gets the request hooks, because no
/// other turn takes a hold.
pub(super) fn assemble(
    key_parts: &[(String, [u8; 32])],
    logins: Arc<dyn LoginStore>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    api_origin: &str,
    mokly_credits: bool,
    entitlements: Arc<dyn Entitlements>,
) -> Result<ModelGateway> {
    let keys = derive_keys(key_parts).context("derive turn-token keys")?;
    let usage = MoklyUsageSink::new(store.clone(), runtime.clone(), entitlements.clone());
    let hooks = mokly_credits.then(|| {
        Arc::new(MoklyCreditHooks::new(
            store.clone(),
            runtime.clone(),
            entitlements,
        )) as Arc<dyn RequestHooks>
    });
    let gateway = Gateway::new(GatewaySettings {
        keys: keys.verifying,
        logins,
        revocations: Arc::new(PostgresRevocationStore::new(store, runtime)),
        usage: Some(Arc::new(usage)),
        hooks,
    })
    .context("initialize model gateway")?;
    let gateway = Arc::new(gateway);
    let gateway_url = format!("{api_origin}{GATEWAY_PATH}{CLAUDE_MODEL_PATH}");
    let git_credential_url = format!("{api_origin}{GATEWAY_PATH}{GIT_CREDENTIAL_PATH}");
    Ok(ModelGateway {
        gateway: gateway.clone(),
        issuer: Arc::new(TurnIssuer::new(
            keys.signing,
            gateway_url,
            git_credential_url,
            mokly_credits,
        )),
        github_tokens: Arc::new(GatewayTokenSource { gateway }),
    })
}
