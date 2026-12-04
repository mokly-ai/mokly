//! A shared in-memory relay for live channel tests.

use mkc_live_interface::error::Result;
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ProjectNotice, RelayMessage, TickBatch};
use tokio::sync::{broadcast, watch};

/// Connects any number of hubs in the same process.
pub struct MemoryRelay {
    events: broadcast::Sender<InboundEvent>,
    ready: watch::Receiver<bool>,
}

impl Default for MemoryRelay {
    fn default() -> Self {
        Self::with_readiness(watch::channel(true).1)
    }
}

impl MemoryRelay {
    /// Create a relay whose tests can control when its subscription is ready.
    pub fn with_readiness(ready: watch::Receiver<bool>) -> Self {
        Self {
            events: broadcast::Sender::new(256),
            ready,
        }
    }

    /// Deliver a notice as a committed database trigger would.
    pub fn inject_notice(&self, notice: ProjectNotice) {
        self.send(InboundEvent::Notice(notice));
    }

    /// Report a subscription gap to all listening replicas.
    pub fn inject_gap(&self) {
        self.send(InboundEvent::Gap);
    }

    pub(super) fn send(&self, event: InboundEvent) {
        let _ = self.events.send(event);
    }
}

impl LiveRelay for MemoryRelay {
    fn readiness(&self) -> watch::Receiver<bool> {
        self.ready.clone()
    }

    fn publish(&self, batch: TickBatch) -> Result<()> {
        for (project, updates) in batch.projects {
            self.send(InboundEvent::Relay(RelayMessage {
                replica: batch.replica,
                project,
                updates,
                gap: false,
            }));
        }
        Ok(())
    }

    fn subscribe(&self) -> broadcast::Receiver<InboundEvent> {
        self.events.subscribe()
    }
}
