//! Connect a live hub to two dedicated Postgres sessions.

use std::sync::Arc;

use mkc_live_interface::error::{Error, Result};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ProjectBatch, TickBatch};
use tokio::sync::{broadcast, mpsc, watch};
use tokio::task::JoinHandle;
use tokio_postgres::tls::NoTlsStream;
use tokio_postgres::{Config, Connection, Socket};

use crate::listener::Listener;
use crate::pending_gaps::{PendingGaps, tick_projects};
use crate::sender::Sender;

pub(super) type PgConnection = Connection<Socket, NoTlsStream>;

const INBOUND_CAPACITY: usize = 256;
const PENDING_TICKS: usize = 1;

/// Relay project notices and client events over Postgres.
///
/// Dropping the relay stops both workers and releases their connections.
pub struct PostgresRelay {
    inbound: broadcast::Sender<InboundEvent>,
    outbound: mpsc::Sender<TickBatch>,
    ready: watch::Receiver<bool>,
    gaps: Arc<PendingGaps>,
    workers: Option<Workers>,
}

struct Workers {
    listener: JoinHandle<()>,
    sender: JoinHandle<()>,
}

#[derive(Debug, thiserror::Error)]
pub(super) enum Failure {
    #[error("[mkc-live-pg] the listener connection closed")]
    ListenerClosed,
    #[error("[mkc-live-pg] the sender connection closed")]
    SenderClosed,
    #[error("[mkc-live-pg] the send queue is full")]
    QueueFull,
    #[error("[mkc-live-pg] the send worker stopped")]
    SenderStopped,
}

impl PostgresRelay {
    /// Start the relay without waiting for either connection.
    ///
    /// Call this on the serving Tokio runtime. Use the same database URL as
    /// the API. The connection uses plain TCP through the local database
    /// endpoint or Cloud SQL proxy.
    pub fn start(database_url: &str) -> Self {
        let inbound = broadcast::Sender::new(INBOUND_CAPACITY);
        let (outbound, batches) = mpsc::channel(PENDING_TICKS);
        let (subscribed, ready) = watch::channel(false);
        let gaps = Arc::new(PendingGaps::default());
        let workers = match database_url.parse::<Config>() {
            Ok(config) => Some(Workers {
                listener: tokio::spawn(Listener::run(config.clone(), inbound.clone(), subscribed)),
                sender: tokio::spawn(Sender::run(config, batches, gaps.clone())),
            }),
            Err(error) => {
                tracing::warn!(?error, "invalid live relay database URL");
                None
            }
        };
        Self {
            inbound,
            outbound,
            ready,
            gaps,
            workers,
        }
    }
}

impl LiveRelay for PostgresRelay {
    fn readiness(&self) -> watch::Receiver<bool> {
        self.ready.clone()
    }

    fn publish(&self, batch: TickBatch) -> Result<()> {
        if batch.projects.values().all(ProjectBatch::is_empty) {
            return Ok(());
        }
        match self.outbound.try_send(batch) {
            Ok(()) => Ok(()),
            Err(mpsc::error::TrySendError::Full(batch)) => {
                self.gaps.extend(tick_projects(&batch));
                Err(Error::internal(Failure::QueueFull))
            }
            Err(mpsc::error::TrySendError::Closed(_)) => {
                Err(Error::internal(Failure::SenderStopped))
            }
        }
    }

    fn subscribe(&self) -> broadcast::Receiver<InboundEvent> {
        self.inbound.subscribe()
    }
}

impl Drop for PostgresRelay {
    fn drop(&mut self) {
        if let Some(workers) = &self.workers {
            workers.listener.abort();
            workers.sender.abort();
        }
    }
}

#[cfg(test)]
#[path = "_tests_/relay_tests.rs"]
mod tests;
