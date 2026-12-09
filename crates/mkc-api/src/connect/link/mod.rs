//! Host listener for the connect sockets held by one API replica.

use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use axum::extract::Request;
use axum::response::Response;
use futures_util::future::BoxFuture;
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::ProjectId;
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::host::Host;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use uuid::Uuid;

mod channels;
mod check;
mod error;
mod handshake;
mod internal;
mod maintenance;
mod records;
mod registry;
mod replica_client;
mod route;
mod screen;
mod screen_failure;
mod screen_request;
mod status;
mod status_queue;
mod status_unusable;
mod status_writes;
mod task;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;

pub use error::{ScreenError, UpgradeError};
pub use handshake::ConnectLinkListener;
pub use internal::{InternalScreenBindError, InternalScreenServer};
pub use replica_client::{HyperReplicaScreenClient, ReplicaScreenClient};
pub use route::open;
pub use screen_request::{ScreenField, ScreenRequest, ScreenRequestError};

use records::LinkRecords;
use registry::Registry;

/// The connect link listener of one API replica.
#[cfg_attr(test, unimock::unimock(api = LinkListenerMock))]
pub trait LinkListener: Send + Sync {
    /// Bind the internal HTTP listener and record its address before serving the API.
    fn bind_internal(
        &self,
        address: SocketAddr,
    ) -> BoxFuture<'_, Result<InternalScreenServer, InternalScreenBindError>>;

    /// Accept the link upgrade. A successful 101 starts the socket task.
    fn upgrade(&self, request: Request) -> BoxFuture<'_, Result<Response, UpgradeError>>;

    /// Send a screen request to the replica that holds the link.
    /// After `Ok`, a socket close or a dropped replica connection fails the response body with a
    /// [`BodyError`](mokly_link::channel::BodyError).
    fn screen(
        &self,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ScreenError>>;

    /// After binding, write the heartbeat and sweep links each heartbeat interval.
    fn maintain(&self) -> BoxFuture<'_, ()>;

    /// Refuse new upgrades, close held sockets with 1001, and wait up to the shutdown deadline.
    fn shut_down(&self) -> BoxFuture<'_, ()>;
}

/// Handles the runner transport of a link that this replica holds.
#[cfg_attr(test, unimock::unimock(api = RunnerHandlerMock))]
pub trait RunnerHandler: Send + Sync {
    /// Use the channel until it ends. The listener drops this future if the
    /// socket ends, or opens a new channel if the future ends first.
    fn serve(&self, link: HeldLink, channel: RunnerChannel) -> BoxFuture<'static, ()>;
}

/// The identity bound to a socket by its link token.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeldLink {
    /// Link ID assigned at exchange.
    pub link_id: Uuid,
    /// Sandbox that owns the link.
    pub sandbox_id: Uuid,
    /// Project that owns the sandbox.
    pub project_id: ProjectId,
    /// Branch bound to the sandbox.
    pub branch: String,
}

/// Timing settings for a link listener. The defaults use the protocol values.
#[derive(Clone, Copy, Debug)]
pub struct LinkTimings {
    /// Interval between a socket's database checks.
    pub check: Duration,
    /// Interval between heartbeat and sweep runs.
    pub heartbeat: Duration,
    /// Age at which a replica heartbeat is stale.
    pub stale_after: Duration,
    /// First delay before reopening a channel or retrying a release.
    pub retry: Duration,
    /// Longest delay between retries.
    pub retry_max: Duration,
    /// Longest wait for sockets to close during shutdown.
    pub shutdown: Duration,
}

/// Timing and admission settings for one link listener.
#[derive(Clone, Copy, Debug)]
pub struct LinkListenerOptions {
    /// Heartbeat, socket check and shutdown intervals.
    pub timings: LinkTimings,
    /// Maximum number of admitted sockets in this process.
    pub links_per_process: usize,
}

impl Default for LinkTimings {
    fn default() -> Self {
        Self {
            check: Duration::from_secs(30),
            heartbeat: Duration::from_secs(30),
            stale_after: Duration::from_secs(90),
            retry: Duration::from_secs(1),
            retry_max: Duration::from_secs(30),
            shutdown: Duration::from_secs(10),
        }
    }
}

struct State {
    records: Arc<dyn LinkRecords>,
    runtime: Arc<dyn Runtime>,
    replica_id: Uuid,
    address: OnceLock<SocketAddr>,
    host: Arc<dyn Host>,
    replica_client: Arc<dyn ReplicaScreenClient>,
    timings: LinkTimings,
    runner: Option<Arc<dyn RunnerHandler>>,
    registry: Arc<Registry>,
    tasks: TaskTracker,
    stopping: CancellationToken,
}
