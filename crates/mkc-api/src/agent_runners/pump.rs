//! Deliver a sandbox's waiting commands on one runner channel.

use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_receiver::Error;
use tokio::sync::{Notify, watch};
use tokio::time;
use uuid::Uuid;

use super::pump_queue::{Lane, Route, WaitingQueue, open};
use super::queue::CommandQueue;
use super::seal::CommandSeal;
use super::sender::RunnerSender;

const FIRST_RETRY: Duration = Duration::from_secs(1);
const MAX_RETRY: Duration = Duration::from_secs(30);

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

enum Round {
    Complete,
    WaitingForTurn,
    Retry,
    Closed,
}

#[derive(Default)]
struct Signals {
    retry_read: Notify,
    turn_sent: Notify,
}

impl CommandPump {
    /// Follow queue wakes until the channel closes. Each lane has one send in flight.
    pub(super) async fn run(&self, wake: watch::Receiver<()>) {
        let (updates, waiting) = watch::channel(Arc::new(WaitingQueue::default()));
        let signals = Signals::default();
        tokio::select! {
            biased;
            () = self.refresh(wake, &updates, &signals.retry_read) => {}
            () = self.run_lane(Lane::Stop, waiting.clone(), &signals) => {}
            () = self.run_lane(Lane::Ordinary, waiting.clone(), &signals) => {}
            () = self.run_lane(Lane::Note, waiting, &signals) => {}
        }
    }

    async fn refresh(
        &self,
        mut wake: watch::Receiver<()>,
        updates: &watch::Sender<Arc<WaitingQueue>>,
        retry_read: &Notify,
    ) {
        let mut retry = FIRST_RETRY;
        loop {
            wake.borrow_and_update();
            let failed = match self.queue.waiting(self.sandbox).await {
                Ok(rows) => {
                    let next = updates.borrow().refresh(rows, self.seal.as_ref());
                    updates.send_replace(Arc::new(next));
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
                }
                () = retry_read.notified() => {}
                () = time::sleep(retry), if failed => {}
            }
            if failed {
                retry = (retry * 2).min(MAX_RETRY);
            }
        }
    }

    async fn run_lane(
        &self,
        lane: Lane,
        mut waiting: watch::Receiver<Arc<WaitingQueue>>,
        signals: &Signals,
    ) {
        let mut retry = FIRST_RETRY;
        loop {
            let snapshot = waiting.borrow_and_update().clone();
            let changed = match self.round(lane, &snapshot, &signals.turn_sent).await {
                Round::Complete => {
                    retry = FIRST_RETRY;
                    waiting.changed().await
                }
                Round::WaitingForTurn => {
                    retry = FIRST_RETRY;
                    tokio::select! {
                        changed = waiting.changed() => changed,
                        () = signals.turn_sent.notified() => Ok(()),
                    }
                }
                Round::Retry => {
                    let changed = tokio::select! {
                        changed = waiting.changed() => changed,
                        () = time::sleep(retry) => {
                            signals.retry_read.notify_one();
                            waiting.changed().await
                        },
                    };
                    retry = (retry * 2).min(MAX_RETRY);
                    changed
                }
                Round::Closed => return,
            };
            if changed.is_err() {
                return;
            }
        }
    }

    async fn round(&self, lane: Lane, waiting: &WaitingQueue, turn_sent: &Notify) -> Round {
        let mut earlier_turns = HashSet::new();
        for queued in waiting.rows() {
            let Some(route) = queued.pending_route() else {
                continue;
            };
            if lane == Lane::Note
                && let Route::Turn(turn) = route
            {
                earlier_turns.insert(turn);
            }
            if route.lane() != lane {
                continue;
            }
            if let Route::Note(Some(turn)) = route
                && earlier_turns.contains(turn)
            {
                return Round::WaitingForTurn;
            }
            match self.deliver(&queued.row).await {
                Round::Complete => {
                    queued.finish();
                    if matches!(route, Route::Turn(_)) {
                        turn_sent.notify_one();
                    }
                }
                outcome => return outcome,
            }
        }
        Round::Complete
    }

    async fn deliver(&self, row: &QueuedRunnerCommand) -> Round {
        let Some(command) = open(row, self.seal.as_ref()) else {
            return Round::Complete;
        };
        match self.sender.send(command).await {
            Ok(()) => Round::Complete,
            Err(Error::TurnEnded) => {
                if self.queue.delete(self.sandbox, row.id).await.is_ok() {
                    Round::Complete
                } else {
                    Round::Retry
                }
            }
            Err(Error::Closed | Error::Transport(_)) => Round::Closed,
            Err(Error::Store(_)) => Round::Retry,
            Err(_) => {
                tracing::warn!(sandbox_id = %self.sandbox, row_id = row.id, "cannot send runner command");
                Round::Complete
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/pump_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/pump_lane_tests.rs"]
mod lane_tests;
