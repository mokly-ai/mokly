//! Deliver a sandbox's waiting commands on one runner channel.

use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

use futures_util::stream::{FuturesUnordered, StreamExt};
use tokio::sync::{Notify, watch};
use tokio::time;
use uuid::Uuid;

use super::pump_queue::WaitingQueue;
use super::pump_send::QueueExit;
use super::queue::CommandQueue;
use super::seal::CommandSeal;
use super::sender::RunnerSender;

/// Delay before the first retry of a failed read or send.
pub(super) const FIRST_RETRY: Duration = Duration::from_secs(1);
/// Limit on the retry delay after repeated failures.
pub(super) const MAX_RETRY: Duration = Duration::from_secs(30);

/// Deliver commands for one sandbox on one accepted runner channel.
pub(super) struct CommandPump {
    /// Sandbox whose commands this channel sends.
    pub(super) sandbox: Uuid,
    /// Store of commands that still wait for this sandbox.
    pub(super) queue: Arc<dyn CommandQueue>,
    /// Open the sealed command rows.
    pub(super) seal: Arc<dyn CommandSeal>,
    /// Admission and transport of this channel.
    pub(super) sender: Arc<dyn RunnerSender>,
}

impl CommandPump {
    /// Read queue wakes and drive the active send queues until the channel closes.
    pub(super) async fn run(&self, wake: watch::Receiver<()>) {
        let (updates, waiting) = watch::channel(WaitingQueue::default());
        let retry_read = Notify::new();
        tokio::select! {
            biased;
            () = self.refresh(wake, &updates, &retry_read) => {}
            () = self.send_queues(waiting, &retry_read) => {}
        }
    }

    async fn refresh(
        &self,
        mut wake: watch::Receiver<()>,
        updates: &watch::Sender<WaitingQueue>,
        retry_read: &Notify,
    ) {
        let mut retry = FIRST_RETRY;
        let mut wake_revision = 0_u64;
        loop {
            let failed = match self.queue.waiting(self.sandbox).await {
                Ok(rows) => {
                    let next = updates
                        .borrow()
                        .refresh(rows, self.seal.as_ref(), wake_revision);
                    updates.send_replace(next);
                    retry = FIRST_RETRY;
                    false
                }
                Err(_) => true,
            };
            tokio::select! {
                changed = wake.changed() => {
                    if changed.is_err() {
                        return;
                    }
                    wake_revision = wake_revision.wrapping_add(1);
                }
                () = retry_read.notified() => {}
                () = time::sleep(retry), if failed => {}
            }
            if failed {
                retry = (retry * 2).min(MAX_RETRY);
            }
        }
    }

    async fn send_queues(&self, mut waiting: watch::Receiver<WaitingQueue>, retry_read: &Notify) {
        let mut active = HashSet::new();
        let mut sends = FuturesUnordered::new();
        loop {
            tokio::select! {
                changed = waiting.changed() => {
                    if changed.is_err() {
                        return;
                    }
                    for key in waiting.borrow().keys() {
                        if active.insert(key.clone()) {
                            let key = key.clone();
                            let snapshot = waiting.clone();
                            sends.push(async move {
                                let exit = self.send_queue(&key, snapshot, retry_read).await;
                                (key, exit)
                            });
                        }
                    }
                }
                Some((key, exit)) = sends.next(), if !sends.is_empty() => {
                    match exit {
                        QueueExit::Drained => { active.remove(&key); }
                        QueueExit::Closed => return,
                    }
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/pump_fixture.rs"]
mod fixture;

#[cfg(test)]
#[path = "_tests_/pump_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/pump_lane_tests.rs"]
mod lane_tests;

#[cfg(test)]
#[path = "_tests_/pump_retry_tests.rs"]
mod retry_tests;

#[cfg(test)]
#[path = "_tests_/pump_thread_tests.rs"]
mod thread_tests;
