//! Compose the gateway with its Postgres stores and the turn issuer.

use std::sync::Arc;

use axum::Router;
use mkc_auth::runtime::Runtime;
use mkc_store_interface::store::Store;
use runner_sidecar::logins::LoginStore;
use runner_sidecar::{Gateway, GatewaySettings};

use crate::error::{ApiErrorResultExt, Result};
use crate::secret_sealing::KeyRing;

use super::issuer::{TurnCredentialIssuer, TurnIssuer};
use super::keys::derive_keys;
use super::login_store::PostgresLoginStore;
use super::revocation_store::PostgresRevocationStore;

/// The path under which the API serves the gateway routes.
const GATEWAY_PATH: &str = "/gateway";
/// The gateway's model base for Claude, which a turn credential names.
const CLAUDE_MODEL_PATH: &str = "/v1/model/claude";

/// The composed model gateway and the issuer of turn credentials.
pub(crate) struct ModelGateway {
    /// The gateway that every replica of its router shares.
    pub(crate) gateway: Arc<Gateway>,
    /// The issuer that signs the credential of each new turn.
    #[cfg_attr(
        not(test),
        expect(dead_code, reason = "Milestone 11 issues the credential of each turn.")
    )]
    pub(crate) issuer: Arc<dyn TurnCredentialIssuer>,
}

impl ModelGateway {
    /// The gateway routes under `/gateway`, without the layers of the REST routes.
    pub(crate) fn router(&self) -> Router {
        Router::new().nest(GATEWAY_PATH, self.gateway.router())
    }
}

/// Compose the gateway over the logins that `key_ring` sealed and the turn rows.
///
/// `key_parts` is the key list of `MKC_SECRET_KEYS`, in its order.
pub(crate) fn compose(
    key_parts: &[(String, [u8; 32])],
    key_ring: Arc<KeyRing>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    api_origin: &str,
) -> Result<ModelGateway> {
    let logins = Arc::new(PostgresLoginStore::new(
        store.clone(),
        key_ring,
        runtime.clone(),
    ));
    assemble(key_parts, logins, store, runtime, api_origin)
}

/// Compose the gateway with the given login store.
pub(super) fn assemble(
    key_parts: &[(String, [u8; 32])],
    logins: Arc<dyn LoginStore>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    api_origin: &str,
) -> Result<ModelGateway> {
    let keys = derive_keys(key_parts).context("derive turn-token keys")?;
    let gateway = Gateway::new(GatewaySettings {
        keys: keys.verifying,
        logins,
        revocations: Arc::new(PostgresRevocationStore::new(store, runtime)),
        usage: None,
    })
    .context("initialize model gateway")?;
    let gateway_url = format!("{api_origin}{GATEWAY_PATH}{CLAUDE_MODEL_PATH}");
    Ok(ModelGateway {
        gateway: Arc::new(gateway),
        issuer: Arc::new(TurnIssuer::new(keys.signing, gateway_url)),
    })
}
