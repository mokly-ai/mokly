//! Route upgrades and track the upgraded sockets through server shutdown.

use std::collections::HashMap;
use std::future::Future;
use std::num::NonZeroUsize;
use std::pin::Pin;
use std::str;
use std::sync::Arc;

use axum::extract::ws::WebSocketUpgrade;
use axum::extract::{FromRequestParts, Request};
use axum::http::HeaderMap;
use axum::response::Response;
use mkc_domain::ids::ProjectId;
use mkc_live::connection::ClientEventKind;
use mkc_live::hub::{LiveHub, ReplicaHub};
use mkc_live::limits::MAX_CLIENT_MESSAGE_BYTES;
use mkc_live_interface::relay::{LiveRelay, ReplicaId};
use mkc_live_pg::relay::PostgresRelay;
use tokio::sync::watch;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::live_clock::LiveClock;
use crate::{request_headers, response};

use super::access::{SocketAccess, UpgradeCredential};
use super::notice_scope;
use super::socket::Socket;

const OUTBOUND_CAPACITY: usize = 256;
const LIVE_PROTOCOL: &str = "mokly.live.v1";
const BEARER_PREFIX: &[u8] = b"mokly.bearer.";

#[cfg_attr(test, unimock::unimock(api = [LiveHandlerMock]))]
pub(crate) trait LiveHandler: Send + Sync {
    fn handle(
        &self,
        params: HashMap<String, String>,
        request: Request,
    ) -> Pin<Box<dyn Future<Output = Response> + Send + '_>>;
}

pub(crate) struct LiveComposition {
    pub(crate) access: Arc<dyn SocketAccess>,
    pub(crate) clock: Arc<dyn LiveClock>,
    pub(crate) relay: Option<Arc<dyn LiveRelay + Send + Sync>>,
    pub(crate) event_kinds: &'static [ClientEventKind],
}

impl LiveComposition {
    pub(crate) fn start(&self, database_url: &str) -> Result<Arc<LiveServer>> {
        let capacity = NonZeroUsize::new(OUTBOUND_CAPACITY)
            .ok_or_else(|| ApiError::internal_message("live outbound queue capacity is zero"))?;
        let relay: Arc<dyn LiveRelay + Send + Sync> = match &self.relay {
            Some(relay) => relay.clone(),
            None => Arc::new(PostgresRelay::start(database_url)),
        };
        let relay_ready = relay.readiness();
        let hub = ReplicaHub::start(
            ReplicaId(Uuid::now_v7()),
            relay.clone(),
            self.event_kinds,
            capacity,
        )
        .context("start live hub")?;
        Ok(Arc::new(LiveServer {
            access: self.access.clone(),
            clock: self.clock.clone(),
            hub: Arc::new(hub),
            relay,
            relay_ready,
            stopping: CancellationToken::new(),
            sockets: TaskTracker::new(),
        }))
    }
}

pub(crate) struct LiveServer {
    access: Arc<dyn SocketAccess>,
    clock: Arc<dyn LiveClock>,
    hub: Arc<dyn LiveHub>,
    relay: Arc<dyn LiveRelay>,
    relay_ready: watch::Receiver<bool>,
    stopping: CancellationToken,
    sockets: TaskTracker,
}

impl LiveServer {
    pub(crate) fn relay(&self) -> &dyn LiveRelay {
        self.relay.as_ref()
    }

    pub(crate) fn shutdown(&self) {
        self.hub.shutdown();
        self.stopping.cancel();
        self.sockets.close();
    }

    pub(crate) async fn wait(&self) {
        self.sockets.wait().await;
    }

    async fn upgrade(&self, params: HashMap<String, String>, request: Request) -> Result<Response> {
        let (mut parts, _) = request.into_parts();
        let upgrade = match WebSocketUpgrade::from_request_parts(&mut parts, &()).await {
            Ok(upgrade) => upgrade,
            Err(_) => return Err(ApiError::ValidationFailed),
        };
        let project = params
            .get("projectId")
            .and_then(|id| id.parse().ok())
            .map(ProjectId)
            .ok_or(ApiError::ValidationFailed)?;
        let credential = upgrade_credential(&upgrade, &parts.headers)?;
        let access = self.access.clone();
        let session = tokio::task::spawn_blocking(move || access.open(project, credential))
            .await
            .context("authorize live socket")??;
        if !*self.relay_ready.borrow() {
            return Err(ApiError::OperationUnavailable);
        }
        let token = self.sockets.token();
        let scopes = session.scopes;
        let connection = self
            .hub
            .register_filtered_subscriber(
                project,
                session.subscriber,
                Box::new(move |kind| notice_scope::permits(scopes, kind)),
            )
            .context("register live socket")?;
        let socket = Socket {
            session: Arc::new(session),
            access: self.access.clone(),
            clock: self.clock.clone(),
            stopping: self.stopping.clone(),
        };
        Ok(upgrade
            .protocols([LIVE_PROTOCOL])
            .max_frame_size(MAX_CLIENT_MESSAGE_BYTES)
            .max_message_size(MAX_CLIENT_MESSAGE_BYTES)
            .on_upgrade(move |stream| async move {
                let _token = token;
                socket.serve(stream, connection).await;
            }))
    }
}

fn upgrade_credential(
    upgrade: &WebSocketUpgrade,
    headers: &HeaderMap,
) -> Result<UpgradeCredential> {
    let cookie = request_headers::session_credential(headers);
    let mut bearers = upgrade
        .requested_protocols()
        .filter_map(|value| value.as_bytes().strip_prefix(BEARER_PREFIX));
    let Some(bearer) = bearers.next() else {
        return Ok(UpgradeCredential::Session {
            origin: request_headers::text(headers, "origin").map(str::to_owned),
            cookie: cookie.map(str::to_owned),
        });
    };
    if cookie.is_some()
        || bearers.next().is_some()
        || !upgrade
            .requested_protocols()
            .any(|value| value == LIVE_PROTOCOL)
    {
        return Err(ApiError::ValidationFailed);
    }
    let bearer = str::from_utf8(bearer)
        .ok()
        .ok_or(ApiError::ValidationFailed)?;
    Ok(UpgradeCredential::Bearer(bearer.to_owned()))
}

impl LiveHandler for LiveServer {
    fn handle(
        &self,
        params: HashMap<String, String>,
        request: Request,
    ) -> Pin<Box<dyn Future<Output = Response> + Send + '_>> {
        Box::pin(async move {
            match self.upgrade(params, request).await {
                Ok(response) => response,
                Err(error) => response::failure(error),
            }
        })
    }
}

impl Drop for LiveServer {
    fn drop(&mut self) {
        self.shutdown();
    }
}
