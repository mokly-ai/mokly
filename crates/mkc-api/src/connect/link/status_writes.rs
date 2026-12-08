//! Save status for one socket at a bounded pace, and include its last pending
//! values in release.

use std::time::Duration;

use chrono::{DateTime, Utc};
use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mkc_store_interface::connect_socket::{FinalSocketStatus, SocketClaim};
use mkc_store_interface::error::Result;
use mokly_link::host::{HostClose, HostLink};
use mokly_link::wire::{Branch, status};
use tokio::time::{self, Instant};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::State;
use super::channels::Backoff;
use super::status_queue::{PendingStatus, Update};

/// The shortest time between two saves of one status type of a socket.
const SAVE_INTERVAL: Duration = Duration::from_secs(1);
/// The longest retry delay, in seconds, that the link record stores.
const STORED_RETRY_SECONDS: u64 = i32::MAX as u64;

/// The last successfully saved values of this socket.
#[derive(Default)]
pub(super) struct SavedStatus {
    serve: Option<status::ServeState>,
    branch: Option<Option<Branch>>,
}

impl SavedStatus {
    fn contains(&self, update: &Update) -> bool {
        match update {
            Update::Serve(value) => self.serve.as_ref() == Some(value),
            Update::Branch(value) => self.branch.as_ref() == Some(value),
        }
    }

    fn record(&mut self, update: Update) {
        match update {
            Update::Serve(value) => self.serve = Some(value),
            Update::Branch(value) => self.branch = Some(value),
        }
    }

    /// Collect any changed values left after the status stream ended.
    pub(super) fn final_status(&self, pending: PendingStatus) -> FinalSocketStatus {
        let mut status = FinalSocketStatus::default();
        for update in pending
            .into_values()
            .into_iter()
            .filter(|update| !self.contains(update))
        {
            match update {
                Update::Serve(state) => status.serve = Some(serve_state(&state)),
                Update::Branch(branch) => {
                    status.branch = Some(branch.map(|branch| branch.as_str().to_owned()));
                }
            }
        }
        status
    }
}

/// The earliest time of the next save of each status type.
#[derive(Default)]
struct SaveTimes {
    serve: Option<Instant>,
    branch: Option<Instant>,
}

impl SaveTimes {
    /// The time to wait for before the value can be saved, while it is still ahead.
    fn wait(&self, update: &Update) -> Option<Instant> {
        let due = match update {
            Update::Serve(_) => self.serve,
            Update::Branch(_) => self.branch,
        }?;
        (due > Instant::now()).then_some(due)
    }

    /// Note a save of the type of the value, which starts now.
    fn start(&mut self, update: &Update) {
        let next = Some(Instant::now() + SAVE_INTERVAL);
        match update {
            Update::Serve(_) => self.serve = next,
            Update::Branch(_) => self.branch = next,
        }
    }
}

impl State {
    /// Save the latest value of each type at most once each second, until the
    /// socket ends. The release saves the values that are still unsaved then.
    pub(super) async fn save_status(
        &self,
        claim: SocketClaim,
        link: &dyn HostLink,
        ended: &CancellationToken,
        pending: &PendingStatus,
    ) -> Option<SavedStatus> {
        let mut backoff = Backoff::new(self.timings);
        let mut saved = SavedStatus::default();
        let mut times = SaveTimes::default();
        loop {
            let next = tokio::select! {
                biased;
                () = ended.cancelled() => break,
                next = pending.next() => next,
            };
            let Some(update) = next else {
                break;
            };
            if saved.contains(&update) {
                pending.remove(&update);
                continue;
            }
            if let Some(due) = times.wait(&update) {
                tokio::select! {
                    biased;
                    () = ended.cancelled() => break,
                    () = time::sleep_until(due) => continue,
                }
            }
            times.start(&update);
            match self.save_update(claim, &update).await {
                Ok(true) => {
                    pending.remove(&update);
                    saved.record(update);
                    backoff.reset();
                }
                Ok(false) => {
                    link.close(HostClose::ShuttingDown);
                    return None;
                }
                Err(error) => {
                    tracing::warn!(link_id = %claim.link_id, ?error, "write connect link status");
                    tokio::select! {
                        biased;
                        () = ended.cancelled() => break,
                        () = self.stopping.cancelled() => break,
                        () = time::sleep(backoff.next_delay()) => {}
                    }
                }
            }
        }
        Some(saved)
    }

    async fn save_update(&self, claim: SocketClaim, update: &Update) -> Result<bool> {
        match update {
            Update::Serve(state) => {
                let stored = serve_state(state);
                self.query("record serve state", move |records| {
                    records.record_serve(claim, &stored)
                })
                .await
            }
            Update::Branch(branch) => {
                let stored = branch.as_ref().map(|branch| branch.as_str().to_owned());
                self.query("record checkout branch", move |records| {
                    records.record_branch(claim, stored.as_deref())
                })
                .await
            }
        }
    }

    pub(super) async fn save_goodbye(&self, link_id: Uuid, at: DateTime<Utc>) {
        let mut backoff = Backoff::new(self.timings);
        loop {
            match self
                .query("record goodbye", move |records| {
                    records.record_goodbye(link_id, at)
                })
                .await
            {
                Ok(()) => return,
                Err(error) => tracing::warn!(%link_id, ?error, "write connect link goodbye"),
            }
            tokio::select! {
                biased;
                () = self.stopping.cancelled() => return,
                () = time::sleep(backoff.next_delay()) => {}
            }
        }
    }
}

/// Whether the link record must keep a shorter retry delay than the machine sent.
/// The status task counts each such value, so a save writes no log of its own.
pub(super) fn retry_clamped(state: &status::ServeState) -> bool {
    matches!(
        state,
        status::ServeState::Stopped { retry_in_seconds } if *retry_in_seconds > STORED_RETRY_SECONDS
    )
}

fn serve_state(state: &status::ServeState) -> ServeState {
    match state {
        status::ServeState::Starting => ServeState::Starting,
        status::ServeState::Ready { source, version } => ServeState::Ready {
            source: match source {
                status::ServeSource::Checkout => ServeSource::Checkout,
                status::ServeSource::Bundled => ServeSource::Bundled,
            },
            version: version.as_str().to_owned(),
        },
        status::ServeState::Stopped { retry_in_seconds } => ServeState::Stopped {
            retry_in_seconds: (*retry_in_seconds).min(STORED_RETRY_SECONDS) as u32,
        },
    }
}

#[cfg(test)]
#[path = "_tests_/status_pace_tests.rs"]
mod status_pace_tests;
