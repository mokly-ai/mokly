//! Receive machine status while its pending values are saved.

use chrono::{DateTime, Utc};
use futures_util::StreamExt;
use mkc_store_interface::connect_socket::SocketClaim;
use mokly_link::host::{ChannelError, HostLink, StatusLines};
use mokly_link::wire::status::StatusLine;
use tokio::time;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::State;
use super::channels::Backoff;
use super::status_writes::{PendingStatus, Update};

impl State {
    pub(super) async fn run_status(
        &self,
        claim: SocketClaim,
        link: &dyn HostLink,
        ended: CancellationToken,
    ) {
        let pending = PendingStatus::default();
        let receive = async {
            let goodbye_at = self
                .receive_status(claim.link_id, link, &ended, &pending)
                .await;
            pending.finish();
            goodbye_at
        };
        let (goodbye_at, saved) =
            tokio::join!(receive, self.save_status(claim, link, &ended, &pending));

        let release = async {
            if let Some(saved) = saved {
                ended.cancelled().await;
                self.release(claim, saved.final_status(pending, claim.link_id))
                    .await;
            }
        };
        let goodbye = async {
            if let Some(at) = goodbye_at {
                self.save_goodbye(claim.link_id, at).await;
            }
        };
        tokio::join!(release, goodbye);
    }

    async fn receive_status(
        &self,
        link_id: Uuid,
        link: &dyn HostLink,
        ended: &CancellationToken,
        pending: &PendingStatus,
    ) -> Option<DateTime<Utc>> {
        let mut backoff = Backoff::new(self.timings);
        loop {
            let result = tokio::select! {
                biased;
                result = link.open_status() => result,
                () = ended.cancelled() => return None,
            };
            match result {
                Ok(lines) => {
                    backoff.reset();
                    if let Some(at) = self.read_status(lines, pending).await {
                        return Some(at);
                    }
                }
                Err(ChannelError::Closed) => return None,
                Err(error) => tracing::debug!(%link_id, %error, "open connect status channel"),
            }
            tokio::select! {
                () = ended.cancelled() => return None,
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }

    async fn read_status(
        &self,
        mut lines: StatusLines,
        pending: &PendingStatus,
    ) -> Option<DateTime<Utc>> {
        while let Some(line) = lines.next().await {
            match line {
                StatusLine::Serve(state) => pending.push(Update::Serve(state)),
                StatusLine::Branch(branch) => pending.push(Update::Branch(branch)),
                StatusLine::Goodbye => return Some(self.runtime.now()),
            }
        }
        None
    }
}

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod tests;
