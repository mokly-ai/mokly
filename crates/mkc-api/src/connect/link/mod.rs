//! Host listener for the connect sockets held by one API replica.

use std::sync::Arc;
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
mod maintenance;
mod records;
mod registry;
mod screen;
mod status;
mod status_writes;
mod task;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;

pub use error::{ScreenError, UpgradeError};
pub use handshake::ConnectLinkListener;

use records::LinkRecords;
use registry::Registry;

/// The connect link listener of one API replica.
pub trait LinkListener: Send + Sync {
    /// Accept the link upgrade. A successful 101 starts the socket task.
    fn upgrade(&self, request: Request) -> BoxFuture<'_, Result<Response, UpgradeError>>;

    /// Forward a screen request to a socket this replica holds.
    fn screen(
        &self,
        link_id: Uuid,
        request: Request<LinkBody>,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ScreenError>>;

    /// Write the replica heartbeat and sweep links each heartbeat interval.
    fn maintain(&self) -> BoxFuture<'_, ()>;

    /// Close held sockets with 1001 and wait up to the shutdown deadline.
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
    host: Arc<dyn Host>,
    timings: LinkTimings,
    runner: Option<Arc<dyn RunnerHandler>>,
    registry: Registry,
    tasks: TaskTracker,
    stopping: CancellationToken,
}
