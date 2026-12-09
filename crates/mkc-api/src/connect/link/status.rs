//! Receive machine status while its pending values are saved.

use chrono::{DateTime, Utc};
use mkc_store_interface::connect_socket::SocketClaim;
use mokly_link::host::{ChannelError, HostLink, StatusLines};
use mokly_link::wire::status::StatusLine;
use tokio::time;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::State;
use super::channels::Backoff;
use super::status_queue::{PendingStatus, Update};
use super::status_unusable::{Unusable, UnusableStatus};
use super::status_writes::retry_clamped;

impl State {
    pub(super) async fn run_status(
        &self,
        claim: SocketClaim,
        link: &dyn HostLink,
        ended: CancellationToken,
    ) {
        let pending = PendingStatus::default();
        let mut unusable = UnusableStatus::new(claim.link_id);
        let receive = async {
            let goodbye_at = self
                .receive_status(claim.link_id, link, &ended, &pending, &mut unusable)
                .await;
            pending.finish();
            goodbye_at
        };
        let (goodbye_at, saved) =
            tokio::join!(receive, self.save_status(claim, link, &ended, &pending));

        let release = async {
            if let Some(saved) = saved {
                ended.cancelled().await;
                self.release(claim, saved.final_status(pending)).await;
            }
        };
        let goodbye = async {
            if let Some(at) = goodbye_at {
                self.save_goodbye(claim.link_id, at).await;
            }
        };
        tokio::join!(release, goodbye);
        unusable.report();
    }

    async fn receive_status(
        &self,
        link_id: Uuid,
        link: &dyn HostLink,
        ended: &CancellationToken,
        pending: &PendingStatus,
        unusable: &mut UnusableStatus,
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
                    if let Some(at) = self.read_status(lines, pending, unusable).await {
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
        unusable: &mut UnusableStatus,
    ) -> Option<DateTime<Utc>> {
        while let Some(read) = lines.read().await {
            match read {
                Ok(StatusLine::Serve(state)) => {
                    if retry_clamped(&state) {
                        unusable.record(Unusable::RetryClamped);
                    }
                    pending.push(Update::Serve(state));
                }
                Ok(StatusLine::Branch(branch)) => pending.push(Update::Branch(branch)),
                Ok(StatusLine::Goodbye) => return Some(self.runtime.now()),
                Err(reason) => unusable.record(Unusable::Line(reason)),
            }
        }
        None
    }
}

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/status_log_tests.rs"]
mod status_log_tests;
