//! One upgraded socket from host connection through release of its claim.

use std::sync::Arc;

use hyper::upgrade::OnUpgrade;
use hyper_util::rt::TokioIo;
use mkc_store_interface::connect_socket::{FinalSocketStatus, SocketClaim, TokenLink};
use mokly_link::host::{HostClose, HostConnection};
use mokly_link::socket::{self, LinkEnd};
use tokio::time;
use tokio_util::sync::CancellationToken;
use tokio_util::task::AbortOnDropHandle;

use super::channels::{Backoff, run_runner};
use super::check::verdict;
use super::registry::{Admission, Entry};
use super::{HeldLink, State};

impl State {
    pub(super) async fn run_socket(
        self: Arc<Self>,
        upgrade: OnUpgrade,
        row: TokenLink,
        admission: Admission,
    ) {
        let link_id = row.link_id;
        let end = {
            let _admission = admission;
            self.upgraded_connection(upgrade, row).await
        };
        if let Some(end) = end {
            tracing::info!(name: "connect link ended", %link_id, ?end, "connect link ended");
        }
    }

    async fn upgraded_connection(
        self: Arc<Self>,
        upgrade: OnUpgrade,
        row: TokenLink,
    ) -> Option<LinkEnd> {
        let link_id = row.link_id;
        let upgraded = match upgrade.await {
            Ok(upgraded) => upgraded,
            Err(error) => {
                tracing::warn!(%link_id, %error, "connect HTTP upgrade failed");
                return None;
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
                return None;
            }
        };
        let held = HeldLink {
            link_id,
            sandbox_id: row.sandbox_id,
            project_id: row.project_id,
            branch: row.branch,
        };
        Some(self.run_connection(held, connection).await)
    }

    async fn run_connection(
        self: Arc<Self>,
        held: HeldLink,
        connection: HostConnection,
    ) -> LinkEnd {
        let HostConnection { link, ended } = connection;
        let link_id = held.link_id;
        if let Some(entry) = self.registry.insert(held, link.clone()) {
            let claim = self.claim(&entry).await;
            if let Some(claim) = claim {
                let (runner, status_ended, status) = self.start_channels(&entry, claim);
                let end = self.watch(link_id, link.as_ref(), ended, claim.since).await;
                drop(runner);
                status_ended.cancel();
                self.registry.remove(&entry);
                if let Err(error) = status.await {
                    tracing::warn!(%link_id, ?error, "connect status task failed");
                    self.release(claim, FinalSocketStatus::default()).await;
                }
                return end;
            }
            self.registry.remove(&entry);
        } else {
            link.close(HostClose::ShuttingDown);
        }
        ended.await
    }

    async fn claim(&self, entry: &Entry) -> Option<SocketClaim> {
        let _gate = entry.claim_gate.lock().await;
        if !self.registry.is_current(entry) {
            entry.link.close(HostClose::ShuttingDown);
            return None;
        }
        let link_id = entry.held.link_id;
        let replica_id = self.replica_id;
        let Some(&address) = self.address.get() else {
            tracing::error!(%replica_id, "connect internal listener has no bound address");
            entry.link.close(HostClose::ShuttingDown);
            return None;
        };
        let now = self.runtime.now();
        match self
            .query("claim connect socket", move |records| {
                records.claim(link_id, replica_id, address, now)
            })
            .await
        {
            Ok(Some(since)) => Some(SocketClaim {
                link_id,
                replica_id,
                since,
            }),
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
        claim: SocketClaim,
    ) -> (
        Option<AbortOnDropHandle<()>>,
        CancellationToken,
        AbortOnDropHandle<()>,
    ) {
        let runner = self.runner.as_ref().map(|handler| {
            let handler = handler.clone();
            let entry = entry.clone();
            let timings = self.timings;
            AbortOnDropHandle::new(tokio::spawn(async move {
                run_runner(entry.link.as_ref(), handler.as_ref(), entry.held, timings).await;
            }))
        });
        let status_ended = CancellationToken::new();
        let status = tokio::spawn({
            let state = self.clone();
            let ended = status_ended.clone();
            let link = entry.link.clone();
            async move {
                state.run_status(claim, link.as_ref(), ended).await;
            }
        });
        (runner, status_ended, AbortOnDropHandle::new(status))
    }

    pub(super) async fn release(&self, claim: SocketClaim, status: FinalSocketStatus) {
        let mut backoff = Backoff::new(self.timings);
        let link_id = claim.link_id;
        loop {
            let now = self.runtime.now();
            let status = status.clone();
            match self
                .query("release connect socket", move |records| {
                    records.release(claim, now, &status)
                })
                .await
            {
                Ok(_) => return,
                Err(error) => tracing::warn!(%link_id, ?error, "release connect socket failed"),
            }
            tokio::select! {
                biased;
                () = self.stopping.cancelled() => return,
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/task_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/task_release_tests.rs"]
mod release_tests;
