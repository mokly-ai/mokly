//! Authenticate and accept a WebSocket upgrade before starting the host role.

use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};

use axum::body::Body;
use axum::extract::Request;
use axum::http::header::{self, HeaderName, HeaderValue};
use axum::http::{HeaderMap, Method, StatusCode, Version};
use axum::response::Response;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use futures_util::future::BoxFuture;
use hyper::upgrade::OnUpgrade;
use mkc_auth::runtime::{Runtime, hash};
use mkc_session_host::error::ScreenError;
use mkc_session_host::replica_client::ReplicaScreenClient;
use mkc_session_host::screen_request::ScreenRequest;
use mkc_store_interface::store::Store;
use mokly_link::channel::LinkBody;
use mokly_link::host::Host;
use ring::digest::{Context, SHA1_FOR_LEGACY_USE_ONLY};
use runner_protocol::files::reads::FileDiffOutcome;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use uuid::Uuid;

use super::diff::{RunnerDiffError, RunnerDiffRequest};
use super::diff_client::{HyperReplicaDiffClient, ReplicaDiffClient};
use super::error::{UpgradeError, UpgradeErrorResultExt};
use super::internal::{InternalScreenBindError, InternalScreenServer};
use super::records::{LinkRecords, StoreLinkRecords};
use super::registry::Registry;
use super::{LinkListener, LinkListenerOptions, RunnerHandler, State};

const WEBSOCKET_GUID: &[u8] = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/// Store-backed listener and its shared socket state.
pub struct ConnectLinkListener {
    state: Arc<State>,
}

/// Clients for the two kinds of requests to an owning replica.
pub(super) struct ReplicaClients {
    /// Forward screen requests.
    pub(super) screen: Arc<dyn ReplicaScreenClient>,
    /// Forward diff requests.
    pub(super) diff: Arc<dyn ReplicaDiffClient>,
}

impl ConnectLinkListener {
    /// Build a listener that persists link state through the platform store.
    pub fn from_store(
        store: Arc<dyn Store>,
        runtime: Arc<dyn Runtime>,
        replica_id: Uuid,
        host: Arc<dyn Host>,
        replica_client: Arc<dyn ReplicaScreenClient>,
        options: LinkListenerOptions,
        runner: Option<Arc<dyn RunnerHandler>>,
    ) -> Self {
        Self::new(
            Arc::new(StoreLinkRecords { store }),
            runtime,
            replica_id,
            host,
            ReplicaClients {
                screen: replica_client,
                diff: Arc::new(HyperReplicaDiffClient::default()),
            },
            options,
            runner,
        )
    }

    pub(super) fn new(
        records: Arc<dyn LinkRecords>,
        runtime: Arc<dyn Runtime>,
        replica_id: Uuid,
        host: Arc<dyn Host>,
        replica_clients: ReplicaClients,
        options: LinkListenerOptions,
        runner: Option<Arc<dyn RunnerHandler>>,
    ) -> Self {
        Self {
            state: Arc::new(State {
                records,
                runtime,
                replica_id,
                address: OnceLock::new(),
                host,
                replica_client: replica_clients.screen,
                replica_diff_client: replica_clients.diff,
                timings: options.timings,
                runner,
                registry: Arc::new(Registry::new(options.links_per_process)),
                tasks: TaskTracker::new(),
                stopping: CancellationToken::new(),
            }),
        }
    }
}

impl LinkListener for ConnectLinkListener {
    fn bind_internal(
        &self,
        address: SocketAddr,
    ) -> BoxFuture<'_, Result<InternalScreenServer, InternalScreenBindError>> {
        Box::pin(self.state.clone().bind_internal(address))
    }

    fn upgrade(&self, mut request: Request) -> BoxFuture<'_, Result<Response, UpgradeError>> {
        Box::pin(async move {
            let (key, token) = validate(&request)?;
            let admission = self.state.registry.admit(&self.state.tasks)?;
            let token_hash = hash(token);
            let row = self
                .state
                .query("find link token", move |records| {
                    records.find_token(&token_hash)
                })
                .await
                .context("read connect link token")?
                .filter(|row| !row.ended && !row.replaced)
                .ok_or(UpgradeError::TokenRefused)?;
            let accept = accept_key(key)?;
            let upgrade = request
                .extensions_mut()
                .remove::<OnUpgrade>()
                .ok_or_else(|| UpgradeError::internal(MissingUpgrade))?;
            let mut response = Response::new(Body::empty());
            *response.status_mut() = StatusCode::SWITCHING_PROTOCOLS;
            response
                .headers_mut()
                .insert(header::UPGRADE, HeaderValue::from_static("websocket"));
            response
                .headers_mut()
                .insert(header::CONNECTION, HeaderValue::from_static("Upgrade"));
            response
                .headers_mut()
                .insert(header::SEC_WEBSOCKET_ACCEPT, accept);
            tokio::spawn(self.state.clone().run_socket(upgrade, row, admission));
            Ok(response)
        })
    }

    fn screen(
        &self,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ScreenError>> {
        Box::pin(self.state.screen(link_id, request))
    }

    fn diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> BoxFuture<'_, Result<FileDiffOutcome, RunnerDiffError>> {
        Box::pin(self.state.diff(link_id, request))
    }

    fn maintain(&self) -> BoxFuture<'_, ()> {
        Box::pin(self.state.maintain())
    }

    fn shut_down(&self) -> BoxFuture<'_, ()> {
        Box::pin(self.state.shut_down())
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/link] missing HTTP upgrade extension")]
struct MissingUpgrade;

fn validate(request: &Request) -> Result<(&str, &str), UpgradeError> {
    if request.method() != Method::GET {
        return Err(UpgradeError::InvalidRequest);
    }
    let headers = request.headers();
    if request.version() != Version::HTTP_11
        || !has_token(headers, header::UPGRADE, b"websocket")
        || !has_token(headers, header::CONNECTION, b"upgrade")
        || single(headers, header::SEC_WEBSOCKET_VERSION)? != "13"
    {
        return Err(UpgradeError::InvalidRequest);
    }

    let key = single(headers, header::SEC_WEBSOCKET_KEY)?;
    let mut decoded = [0; 18];
    if !matches!(STANDARD.decode_slice(key, &mut decoded), Ok(16)) {
        return Err(UpgradeError::InvalidRequest);
    }

    let authorization = single(headers, header::AUTHORIZATION)?;
    let (scheme, token) = authorization
        .split_once(' ')
        .ok_or(UpgradeError::InvalidRequest)?;
    let token = token.trim_start_matches(' ');
    let value = token.trim_end_matches('=');
    if !scheme.eq_ignore_ascii_case("Bearer")
        || value.is_empty()
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._~+/-".contains(&byte))
    {
        return Err(UpgradeError::InvalidRequest);
    }
    Ok((key, token))
}

fn has_token(headers: &HeaderMap, name: HeaderName, token: &[u8]) -> bool {
    headers
        .get_all(name)
        .iter()
        .flat_map(|value| value.as_bytes().split(|byte| *byte == b','))
        .any(|value| value.trim_ascii().eq_ignore_ascii_case(token))
}

fn single(headers: &HeaderMap, name: HeaderName) -> Result<&str, UpgradeError> {
    let all = headers.get_all(name);
    let mut values = all.iter();
    match (values.next(), values.next()) {
        (Some(value), None) => value.to_str().ok().ok_or(UpgradeError::InvalidRequest),
        _ => Err(UpgradeError::InvalidRequest),
    }
}

fn accept_key(key: &str) -> Result<HeaderValue, UpgradeError> {
    let mut digest = Context::new(&SHA1_FOR_LEGACY_USE_ONLY);
    digest.update(key.as_bytes());
    digest.update(WEBSOCKET_GUID);
    HeaderValue::from_str(&STANDARD.encode(digest.finish())).context("encode WebSocket accept key")
}

#[cfg(test)]
#[path = "_tests_/handshake_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/admission_tests.rs"]
mod admission_tests;

#[cfg(test)]
#[path = "_tests_/admission_cleanup_tests.rs"]
mod admission_cleanup_tests;

#[cfg(test)]
#[path = "_tests_/upgrade_shutdown_tests.rs"]
mod upgrade_shutdown_tests;
