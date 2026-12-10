//! Host listener for the connect sockets held by one API replica.

use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use axum::extract::Request;
use axum::response::Response;
use futures_util::future::BoxFuture;
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::ProjectId;
use mkc_session_host::error::ScreenError;
use mkc_session_host::replica_client::ReplicaScreenClient;
use mkc_session_host::screen_request::ScreenRequest;
use mkc_store_interface::connect_replica::REPLICA_STALE_AFTER;
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::host::Host;
use runner_protocol::files::reads::FileDiffOutcome;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use uuid::Uuid;

mod channels;
mod check;
mod diff;
mod diff_client;
mod error;
mod handshake;
mod internal;
mod internal_diff;
mod maintenance;
mod records;
mod registry;
mod route;
mod screen;
mod status;
mod status_queue;
mod status_unusable;
mod status_writes;
mod task;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;

pub use diff::{RunnerDiffError, RunnerDiffRequest};
pub use error::UpgradeError;
pub use handshake::ConnectLinkListener;
pub use internal::{InternalScreenBindError, InternalScreenServer};
pub use route::open;

use diff_client::ReplicaDiffClient;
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

    /// Read a file diff from the runner on the replica that holds the link.
    fn diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> BoxFuture<'_, Result<FileDiffOutcome, RunnerDiffError>>;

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

    /// Ask the open runner channel of this link for a file diff.
    fn diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> BoxFuture<'static, Result<FileDiffOutcome, RunnerDiffError>>;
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
            stale_after: REPLICA_STALE_AFTER,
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
    replica_diff_client: Arc<dyn ReplicaDiffClient>,
    timings: LinkTimings,
    runner: Option<Arc<dyn RunnerHandler>>,
    registry: Arc<Registry>,
    tasks: TaskTracker,
    stopping: CancellationToken,
}
