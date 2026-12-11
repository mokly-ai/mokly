//! Route upgrades and track the upgraded sockets through server shutdown.

use std::collections::HashMap;
use std::future::Future;
use std::num::NonZeroUsize;
use std::pin::Pin;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use axum::extract::ws::WebSocketUpgrade;
use axum::extract::{FromRequestParts, Request};
use axum::response::Response;
use mkc_domain::ids::ProjectId;
use mkc_live::connection::{ClientEventKind, PRESENCE_EVENT_KINDS};
use mkc_live::hub::{LiveHub, ReplicaHub};
use mkc_live::limits::MAX_CLIENT_MESSAGE_BYTES;
use mkc_live_interface::relay::{LiveRelay, RelayShutdown, ReplicaId};
use mkc_live_pg::relay::PostgresRelay;
use tokio::sync::watch;
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::live_clock::LiveClock;
use crate::{request_headers, response};

use super::access::SocketAccess;
use super::socket::Socket;

const OUTBOUND_CAPACITY: usize = 256;
const RELAY_SHUTDOWN_LIMIT: Duration = Duration::from_secs(5);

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
        let event_kinds = [PRESENCE_EVENT_KINDS, self.event_kinds].concat();
        let hub = ReplicaHub::start(ReplicaId(Uuid::now_v7()), relay, &event_kinds, capacity)
            .context("start live hub")?;
        Ok(Arc::new(LiveServer {
            access: self.access.clone(),
            clock: self.clock.clone(),
            hub: Arc::new(hub),
            relay_ready,
            stopping: CancellationToken::new(),
            sockets: TaskTracker::new(),
            relay_drain: Mutex::default(),
        }))
    }
}

pub(crate) struct LiveServer {
    access: Arc<dyn SocketAccess>,
    clock: Arc<dyn LiveClock>,
    hub: Arc<dyn LiveHub>,
    relay_ready: watch::Receiver<bool>,
    stopping: CancellationToken,
    sockets: TaskTracker,
    relay_drain: Mutex<Option<RelayDrain>>,
}

struct RelayDrain {
    deadline: Instant,
    completion: RelayShutdown,
}

impl RelayDrain {
    async fn wait(self, clock: &dyn LiveClock) {
        tokio::select! {
            biased;
            result = self.completion => {
                if let Err(error) = result {
                    tracing::warn!(%error, "live relay could not publish final departures");
                }
            }
            () = clock.wait_until(self.deadline) => {
                tracing::warn!("live relay did not finish before the shutdown deadline");
            }
        }
    }
}

impl LiveServer {
    pub(crate) fn shutdown(&self) {
        let mut drain = self
            .relay_drain
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let deadline = self.clock.now() + RELAY_SHUTDOWN_LIMIT;
        if let Some(completion) = self.hub.shutdown() {
            *drain = Some(RelayDrain {
                deadline,
                completion,
            });
        }
        self.stopping.cancel();
        self.sockets.close();
    }

    pub(crate) async fn wait(&self) {
        let relay = async {
            self.stopping.cancelled().await;
            let drain = self
                .relay_drain
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take();
            if let Some(drain) = drain {
                drain.wait(self.clock.as_ref()).await;
            }
        };
        tokio::join!(self.sockets.wait(), relay);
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
        let origin = request_headers::text(&parts.headers, "origin").map(str::to_owned);
        let credential = request_headers::session_credential(&parts.headers).map(str::to_owned);
        let access = self.access.clone();
        let (session, name) = tokio::task::spawn_blocking(move || {
            access.open(project, origin.as_deref(), credential.as_deref())
        })
        .await
        .context("authorize live socket")??;
        if !*self.relay_ready.borrow() {
            return Err(ApiError::OperationUnavailable);
        }
        let token = self.sockets.token();
        let connection = self
            .hub
            .register(project, session.user, name)
            .context("register live socket")?;
        let socket = Socket {
            session: Arc::new(session),
            access: self.access.clone(),
            clock: self.clock.clone(),
            stopping: self.stopping.clone(),
        };
        Ok(upgrade
            .max_frame_size(MAX_CLIENT_MESSAGE_BYTES)
            .max_message_size(MAX_CLIENT_MESSAGE_BYTES)
            .on_upgrade(move |stream| async move {
                let _token = token;
                socket.serve(stream, connection).await;
            }))
    }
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

#[cfg(test)]
#[path = "_tests_/handler_tests.rs"]
mod handler_tests;
