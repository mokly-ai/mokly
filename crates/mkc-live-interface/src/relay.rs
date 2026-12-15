//! Tick publication and live subscription contracts for relay adapters.

use std::collections::BTreeMap;
use std::future::Future;
use std::pin::Pin;

use mkc_domain::ids::ProjectId;
use serde::{Deserialize, Serialize};
use tokio::sync::{broadcast, watch};
use uuid::Uuid;

use crate::error::Result;
use crate::messages::{Notice, PeerEvent};
use crate::presence::Participant;

/// The identity of a running hub. Each replica uses its own value.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(transparent)]
pub struct ReplicaId(
    /// The identity assigned by the replica's composition root.
    pub Uuid,
);

/// A notice with the project that must receive it.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
pub struct ProjectNotice {
    /// The project of the changed record.
    pub project: ProjectId,
    /// The contents of the socket notice.
    #[serde(flatten)]
    pub notice: Notice,
}

/// Updates from one replica for one project.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct RelayMessage {
    /// The hub that sent the updates.
    pub replica: ReplicaId,
    /// The project of every update in this message.
    pub project: ProjectId,
    /// The updates to apply after the gap mark.
    #[serde(flatten)]
    pub updates: ProjectBatch,
    /// The sender dropped updates of this project.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub gap: bool,
}

/// The updates collected for one project.
#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
pub struct ProjectBatch {
    /// The participants of the sending replica, with their current state.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub present: Vec<Participant>,
    /// The events to send to the project's sockets.
    pub events: Vec<PeerEvent>,
    /// The connections that left the sending replica.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub left: Vec<Uuid>,
    /// Ask the other replicas for a presence heartbeat.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub sync: bool,
}

impl ProjectBatch {
    /// Whether the batch has any updates or a sync request.
    pub fn is_empty(&self) -> bool {
        self.present.is_empty() && self.events.is_empty() && self.left.is_empty() && !self.sync
    }
}

/// Updates to publish in one transaction, grouped by project.
#[derive(Clone, Debug, PartialEq)]
pub struct TickBatch {
    /// The hub that collected these updates.
    pub replica: ReplicaId,
    /// The updates to publish together.
    pub projects: BTreeMap<ProjectId, ProjectBatch>,
}

/// An item received from the relay.
#[derive(Clone, Debug, PartialEq)]
pub enum InboundEvent {
    /// A committed change to a stored record.
    Notice(ProjectNotice),
    /// Updates from one replica for one project.
    Relay(RelayMessage),
    /// A committed runner command waits for the runner of a sandbox record. Live sockets get
    /// nothing from it.
    RunnerCommand {
        /// The sandbox record whose runner gets the command.
        sandbox: Uuid,
    },
    /// The listener subscribed again after it could have missed messages.
    Gap,
}

/// Completion of a relay's final publication.
pub type RelayShutdown = Pin<Box<dyn Future<Output = Result<()>> + Send>>;

/// The transport for project notices, presence and client events between replicas.
#[unimock::unimock(api = LiveRelayMock)]
pub trait LiveRelay: Send + Sync {
    /// Report whether the relay has subscribed at least once.
    ///
    /// The value starts true for a relay that is already ready. Once true,
    /// it stays true across listener reconnects.
    fn readiness(&self) -> watch::Receiver<bool>;

    /// Submit a batch of updates as a single publication.
    ///
    /// Return without waiting for transport I/O. The adapter can split the
    /// batch into messages for the same transport transaction. An empty batch
    /// needs no transport operation.
    fn publish(&self, batch: TickBatch) -> Result<()>;

    /// Stop admitting this replica's updates and queue its final departures.
    ///
    /// The returned future reports the result after the sender processes its
    /// earlier publications and completes the final one. The caller limits the wait.
    fn shutdown(&self, departures: TickBatch) -> RelayShutdown;

    /// Subscribe to new notices, relay messages, runner command notices, and gaps.
    ///
    /// Keep the subscription open across listener reconnects. Send a gap
    /// after subscribing again. The hub also treats a lagged receiver as a gap.
    fn subscribe(&self) -> broadcast::Receiver<InboundEvent>;
}

#[cfg(test)]
#[path = "_tests_/relay_tests.rs"]
mod relay_tests;
