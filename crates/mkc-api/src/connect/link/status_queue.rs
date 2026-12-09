//! The latest unsaved status values of one socket, for one reader and one writer.

use std::collections::VecDeque;
use std::mem::discriminant;
use std::sync::{Mutex, MutexGuard, PoisonError};

use mokly_link::wire::{Branch, status};
use tokio::sync::Notify;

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

    pub(super) async fn next(&self) -> Option<Update> {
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
    pub(super) fn remove(&self, update: &Update) {
        self.lock().values.retain(|item| item != update);
    }

    /// Take the values that are still unsaved after the reader and the writer stopped.
    pub(super) fn into_values(self) -> VecDeque<Update> {
        self.queue
            .into_inner()
            .unwrap_or_else(PoisonError::into_inner)
            .values
    }

    fn lock(&self) -> MutexGuard<'_, Queue> {
        self.queue.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
