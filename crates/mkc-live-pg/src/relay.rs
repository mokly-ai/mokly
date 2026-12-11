//! Connect a live hub to two dedicated Postgres sessions.

use std::future::ready;
use std::sync::Arc;

use mkc_live_interface::error::{Error, ErrorResultExt, Result};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ProjectBatch, RelayShutdown, TickBatch};
use tokio::sync::{broadcast, mpsc, watch};
use tokio::task::JoinHandle;
use tokio_postgres::tls::NoTlsStream;
use tokio_postgres::{Config, Connection, Socket};

use crate::listener::Listener;
use crate::pending_gaps::PendingGaps;
use crate::publications::PendingPublications;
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
    pending: Arc<PendingPublications>,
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
        let pending = Arc::new(PendingPublications::default());
        let workers = match database_url.parse::<Config>() {
            Ok(config) => Some(Workers {
                listener: tokio::spawn(Listener::run(config.clone(), inbound.clone(), subscribed)),
                sender: tokio::spawn(Sender::run(config, batches, gaps.clone(), pending.clone())),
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
            pending,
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
        self.pending.publish(&self.outbound, &self.gaps, batch)
    }

    fn shutdown(&self, departures: TickBatch) -> RelayShutdown {
        if self.outbound.is_closed() {
            let result = if departures.projects.values().all(ProjectBatch::is_empty) {
                Ok(())
            } else {
                Err(Error::internal(Failure::SenderStopped))
            };
            return Box::pin(ready(result));
        }
        let completion = self.pending.close(departures);
        Box::pin(async move {
            completion?
                .await
                .context("wait for the final live relay publication")?
        })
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
