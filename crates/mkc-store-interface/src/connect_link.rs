//! Records written by code exchange and current link state read by the agents panel.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::Result;

/// Operating system reported by the connecting machine.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConnectPlatform {
    /// Linux.
    Linux,
    /// macOS.
    Macos,
}

/// A fresh link created by an exchange. The insert starts it offline.
#[derive(Clone, Debug)]
pub struct ConnectLink {
    /// Link ID assigned at exchange.
    pub id: Uuid,
    /// Sandbox that owns this link.
    pub sandbox_id: Uuid,
    /// Project that owns the sandbox.
    pub project_id: ProjectId,
    /// Branch bound to the sandbox.
    pub branch: String,
    /// SHA-256 of the plaintext link token.
    pub token_hash: String,
    /// Link protocol version accepted at exchange.
    pub link_version: i32,
    /// Mokly CLI version reported at exchange.
    pub mokly_version: String,
    /// Operating system reported at exchange.
    pub platform: ConnectPlatform,
    /// Machine label reported at exchange.
    pub machine_label: String,
    /// Checkout identity reported at exchange.
    pub checkout_id: String,
    /// Checkout commit reported at exchange.
    pub head_sha: String,
    /// Initial checkout branch reported at exchange.
    pub checkout_branch: Option<String>,
    /// Time at which the exchange created the link.
    pub created_at: DateTime<Utc>,
}

/// Source of the running serve process.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ServeSource {
    /// The machine runs serve from the checkout.
    Checkout,
    /// The machine runs the bundled serve process.
    Bundled,
}

/// Latest serve state reported by the machine.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ServeState {
    /// The machine is starting serve.
    Starting,
    /// Serve is ready to answer requests.
    Ready {
        /// Source of the server code.
        source: ServeSource,
        /// Version reported by the server.
        version: String,
    },
    /// Serve has stopped.
    Stopped {
        /// Seconds before the machine retries serve.
        retry_in_seconds: u32,
    },
}

/// Current link of a sandbox, including the latest state from its socket.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LinkState {
    /// ID assigned by the exchange that created the link.
    pub link_id: Uuid,
    /// Time at which the exchange created the link.
    pub created_at: DateTime<Utc>,
    /// Whether the link listener records an active socket. Initially false.
    pub online: bool,
    /// Replica that holds the socket, set by the link listener. Absent while offline.
    pub replica_id: Option<Uuid>,
    /// Last online or offline change from the listener. The exchange sets the initial time.
    pub online_changed_at: DateTime<Utc>,
    /// Latest serve state from the link listener. Absent until the first serve status line.
    pub serve: Option<ServeState>,
    /// The exchange sets the branch. The listener updates it on each branch status line.
    /// A detached checkout has no branch.
    pub checkout_branch: Option<String>,
    /// Time when the link listener received a goodbye. Absent until a goodbye arrives.
    pub goodbye_at: Option<DateTime<Utc>>,
    /// Time when the link listener recorded that the sandbox ended. Absent while it runs.
    pub ended_at: Option<DateTime<Utc>>,
}

/// Connect link queries within the caller's transaction.
#[unimock::unimock(api = ConnectLinksMock)]
pub trait ConnectLinks {
    /// Insert a new current link with its initial offline state.
    fn insert_connect_link(&mut self, value: &ConnectLink) -> Result<()>;
    /// Mark the current link replaced and report whether one was present.
    fn replace_connect_link(&mut self, sandbox_id: Uuid, now: DateTime<Utc>) -> Result<bool>;
    /// Read the current link, including an offline or ended link, if present.
    fn connect_link_state(&mut self, sandbox_id: Uuid) -> Result<Option<LinkState>>;
}
