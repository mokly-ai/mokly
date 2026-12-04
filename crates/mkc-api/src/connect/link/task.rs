//! One upgraded socket from host connection through release of its claim.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use hyper::upgrade::OnUpgrade;
use hyper_util::rt::TokioIo;
use mkc_store_interface::connect_socket::TokenLink;
use mokly_link::host::{HostClose, HostConnection};
use mokly_link::socket;
use tokio::sync::oneshot;
use tokio::time;
use tokio_util::sync::CancellationToken;
use tokio_util::task::AbortOnDropHandle;
use uuid::Uuid;

use super::channels::{Backoff, run_runner};
use super::check::{replaced, verdict};
use super::registry::Entry;
use super::{HeldLink, State};

impl State {
    pub(super) async fn run_socket(self: Arc<Self>, upgrade: OnUpgrade, row: TokenLink) {
        let link_id = row.link_id;
        let upgraded = match upgrade.await {
            Ok(upgraded) => upgraded,
            Err(error) => {
                tracing::warn!(%link_id, %error, "connect HTTP upgrade failed");
                return;
            }
        };
        let connection = match self
            .host
            .connect(socket::server(TokioIo::new(upgraded)))
            .await
        {
            Ok(connection) => connection,
            Err(error) => {
                tracing::warn!(%link_id, %error, "connect host setup failed");
                return;
            }
        };
        let held = HeldLink {
            link_id,
            sandbox_id: row.sandbox_id,
            project_id: row.project_id,
            branch: row.branch,
        };
        self.run_connection(held, row.replaced, connection).await;
    }

    async fn run_connection(
        self: Arc<Self>,
        held: HeldLink,
        was_replaced: bool,
        connection: HostConnection,
    ) {
        let HostConnection { link, ended } = connection;
        let link_id = held.link_id;
        if was_replaced {
            link.close(replaced());
        } else if let Some(entry) = self.registry.insert(held, link.clone()) {
            let claim = self.claim(&entry).await;
            if let Some(since) = claim {
                let (runner, status_ended, status) = self.start_channels(&entry);
                let end = self.watch(link_id, link.as_ref(), ended, since).await;
                drop(runner);
                status_ended.cancel();
                if let Err(error) = status.await {
                    tracing::warn!(%link_id, ?error, "connect status task failed");
                }
                self.registry.remove(&entry);
                self.release(link_id, since).await;
                tracing::info!(%link_id, ?end, "connect link ended");
                return;
            }
            self.registry.remove(&entry);
        } else {
            link.close(HostClose::ShuttingDown);
        }
        let end = ended.await;
        tracing::info!(%link_id, ?end, "connect link ended");
    }

    async fn claim(&self, entry: &Entry) -> Option<DateTime<Utc>> {
        let _gate = entry.claim_gate.lock().await;
        if !self.registry.is_current(entry) {
            entry.link.close(HostClose::ShuttingDown);
            return None;
        }
        let link_id = entry.held.link_id;
        let replica_id = self.replica_id;
        let now = self.runtime.now();
        match self
            .query("claim connect socket", move |records| {
                records.claim(link_id, replica_id, now)
            })
            .await
        {
            Ok(Some(since)) => Some(since),
            Ok(None) => {
                let close = verdict(self.check(link_id).await, replica_id, None);
                entry.link.close(close.unwrap_or(HostClose::ShuttingDown));
                None
            }
            Err(error) => {
                tracing::error!(%link_id, ?error, "claim connect socket failed");
                entry.link.close(HostClose::ShuttingDown);
                None
            }
        }
    }

    fn start_channels(
        self: &Arc<Self>,
        entry: &Entry,
    ) -> (
        Option<AbortOnDropHandle<()>>,
        CancellationToken,
        AbortOnDropHandle<()>,
    ) {
        let (runner, first_runner_open) = match &self.runner {
            Some(handler) => {
                let (ready, waiting) = oneshot::channel();
                let handler = handler.clone();
                let entry = entry.clone();
                let timings = self.timings;
                let runner = tokio::spawn(async move {
                    run_runner(
                        entry.link.as_ref(),
                        handler.as_ref(),
                        entry.held,
                        ready,
                        timings,
                    )
                    .await;
                });
                (Some(AbortOnDropHandle::new(runner)), Some(waiting))
            }
            None => (None, None),
        };
        let status_ended = CancellationToken::new();
        let status = tokio::spawn({
            let state = self.clone();
            let ended = status_ended.clone();
            let link_id = entry.held.link_id;
            let link = entry.link.clone();
            async move {
                if let Some(waiting) = first_runner_open {
                    let _ = waiting.await;
                }
                state.run_status(link_id, link.as_ref(), ended).await;
            }
        });
        (runner, status_ended, AbortOnDropHandle::new(status))
    }

    async fn release(&self, link_id: Uuid, since: DateTime<Utc>) {
        let mut backoff = Backoff::new(self.timings);
        let replica_id = self.replica_id;
        loop {
            let now = self.runtime.now();
            match self
                .query("release connect socket", move |records| {
                    records.release(link_id, replica_id, since, now)
                })
                .await
            {
                Ok(_) => return,
                Err(error) => tracing::warn!(%link_id, ?error, "release connect socket failed"),
            }
            if self.stopping.is_cancelled() {
                return;
            }
            tokio::select! {
                () = self.stopping.cancelled() => {}
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }
}
