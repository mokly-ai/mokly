//! Save status for one socket and include its last pending values in release.

use std::collections::VecDeque;
use std::mem::discriminant;
use std::sync::{Mutex, MutexGuard, PoisonError};

use chrono::{DateTime, Utc};
use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mkc_store_interface::connect_socket::{FinalSocketStatus, SocketClaim};
use mkc_store_interface::error::Result;
use mokly_link::host::{HostClose, HostLink};
use mokly_link::wire::{Branch, status};
use tokio::sync::Notify;
use tokio::time;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::State;
use super::channels::Backoff;

/// A status value that can be saved only under the socket's claim.
#[derive(Clone, PartialEq, Eq)]
pub(super) enum Update {
    Serve(status::ServeState),
    Branch(Option<Branch>),
}

/// A queue for one reader and one writer with at most one value of each type.
#[derive(Default)]
pub(super) struct PendingStatus {
    queue: Mutex<Queue>,
    changed: Notify,
}

#[derive(Default)]
struct Queue {
    values: VecDeque<Update>,
    finished: bool,
}

impl PendingStatus {
    pub(super) fn push(&self, update: Update) {
        let kind = discriminant(&update);
        {
            let mut queue = self.lock();
            queue.values.retain(|item| discriminant(item) != kind);
            queue.values.push_back(update);
        }
        self.changed.notify_one();
    }

    pub(super) fn finish(&self) {
        self.lock().finished = true;
        self.changed.notify_one();
    }

    async fn next(&self) -> Option<Update> {
        loop {
            {
                let queue = self.lock();
                let next = queue.values.front();
                if next.is_some() || queue.finished {
                    return next.cloned();
                }
            }
            self.changed.notified().await;
        }
    }

    /// Remove a processed value only if the reader has not replaced it.
    fn remove(&self, update: &Update) {
        self.lock().values.retain(|item| item != update);
    }

    fn lock(&self) -> MutexGuard<'_, Queue> {
        self.queue.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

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
    pub(super) fn final_status(&self, pending: PendingStatus, link_id: Uuid) -> FinalSocketStatus {
        let queue = pending
            .queue
            .into_inner()
            .unwrap_or_else(PoisonError::into_inner);
        let mut status = FinalSocketStatus::default();
        for update in queue
            .values
            .into_iter()
            .filter(|update| !self.contains(update))
        {
            match update {
                Update::Serve(state) => status.serve = Some(serve_state(link_id, &state)),
                Update::Branch(branch) => {
                    status.branch = Some(branch.map(|branch| branch.as_str().to_owned()));
                }
            }
        }
        status
    }
}

impl State {
    pub(super) async fn save_status(
        &self,
        claim: SocketClaim,
        link: &dyn HostLink,
        ended: &CancellationToken,
        pending: &PendingStatus,
    ) -> Option<SavedStatus> {
        let mut backoff = Backoff::new(self.timings);
        let mut saved = SavedStatus::default();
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
                let stored = serve_state(claim.link_id, state);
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

fn serve_state(link_id: Uuid, state: &status::ServeState) -> ServeState {
    match state {
        status::ServeState::Starting => ServeState::Starting,
        status::ServeState::Ready { source, version } => ServeState::Ready {
            source: match source {
                status::ServeSource::Checkout => ServeSource::Checkout,
                status::ServeSource::Bundled => ServeSource::Bundled,
            },
            version: version.as_str().to_owned(),
        },
        status::ServeState::Stopped { retry_in_seconds } => {
            let max = i32::MAX as u64;
            if *retry_in_seconds > max {
                tracing::warn!(%link_id, retry_in_seconds, "clamp connect serve retry seconds");
            }
            ServeState::Stopped {
                retry_in_seconds: (*retry_in_seconds).min(max) as u32,
            }
        }
    }
}
