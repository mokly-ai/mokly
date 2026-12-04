//! Receive machine status while its pending values are saved.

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
            self.receive_status(claim.link_id, link, ended, &pending)
                .await;
            pending.finish();
        };
        tokio::join!(receive, self.save_status(claim, link, &pending));
    }

    async fn receive_status(
        &self,
        link_id: Uuid,
        link: &dyn HostLink,
        ended: CancellationToken,
        pending: &PendingStatus,
    ) {
        let mut backoff = Backoff::new(self.timings);
        loop {
            let result = tokio::select! {
                biased;
                result = link.open_status() => result,
                () = ended.cancelled() => return,
            };
            match result {
                Ok(lines) => {
                    backoff.reset();
                    if self.read_status(lines, pending).await {
                        return;
                    }
                }
                Err(ChannelError::Closed) => return,
                Err(error) => tracing::debug!(%link_id, %error, "open connect status channel"),
            }
            tokio::select! {
                () = ended.cancelled() => return,
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }

    async fn read_status(&self, mut lines: StatusLines, pending: &PendingStatus) -> bool {
        while let Some(line) = lines.next().await {
            match line {
                StatusLine::Serve(state) => pending.push(Update::Serve(state)),
                StatusLine::Branch(branch) => pending.push(Update::Branch(branch)),
                StatusLine::Goodbye => {
                    pending.push(Update::Goodbye(self.runtime.now()));
                    return true;
                }
            }
        }
        false
    }
}

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod tests;
