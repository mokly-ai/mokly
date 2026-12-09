//! Send one queue in order and retry its pending row on a store error.

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_receiver::Error;
use tokio::sync::{Notify, watch};
use tokio::time;

use super::pump::{CommandPump, FIRST_RETRY, MAX_RETRY};
use super::pump_queue::{Cursor, QueueKey, WaitingQueue};
use super::seal::open_waiting;

/// The reason a send queue ended.
pub(super) enum QueueExit {
    /// The queue has no rows left to send.
    Drained,
    /// The channel can no longer send any commands.
    Closed,
}

enum Delivery {
    Settled,
    Retry,
    Closed,
}

impl CommandPump {
    /// Send the rows of one queue until it empties or the channel closes.
    pub(super) async fn send_queue(
        &self,
        key: &QueueKey,
        mut waiting: watch::Receiver<WaitingQueue>,
        retry_read: &Notify,
    ) -> QueueExit {
        let mut cursor = Cursor::default();
        let mut retry = FIRST_RETRY;
        let mut retry_id = None;
        loop {
            let (entry, wake_revision) = {
                let snapshot = waiting.borrow_and_update();
                (snapshot.next(key, &mut cursor), snapshot.wake_revision)
            };
            let Some(entry) = entry else {
                return QueueExit::Drained;
            };
            if let Some(turn) = entry.turn {
                tokio::select! {
                    changed = waiting.changed() => {
                        if changed.is_err() {
                            return QueueExit::Drained;
                        }
                    }
                    () = turn.wait_for_turn() => {}
                }
                continue;
            }
            let row = &entry.command.row;
            match self.deliver(row).await {
                Delivery::Settled => entry.command.finish(),
                Delivery::Closed => return QueueExit::Closed,
                Delivery::Retry => {
                    if retry_id != Some(row.id) {
                        retry_id = Some(row.id);
                        retry = FIRST_RETRY;
                    }
                    let updated = tokio::select! {
                        updated = async { waiting.wait_for(|snapshot| snapshot.retry_or_removed(wake_revision, row.id)).await.is_ok() } => {
                            updated
                        }
                        () = time::sleep(retry) => {
                            retry_read.notify_one();
                            waiting.changed().await.is_ok()
                        }
                    };
                    if !updated {
                        return QueueExit::Drained;
                    }
                    retry = (retry * 2).min(MAX_RETRY);
                }
            }
        }
    }

    async fn deliver(&self, row: &QueuedRunnerCommand) -> Delivery {
        let Some(command) = open_waiting(row, self.seal.as_ref()) else {
            return Delivery::Settled;
        };
        match self.sender.send(command).await {
            Ok(()) => Delivery::Settled,
            Err(Error::TurnEnded) => {
                if self.queue.delete(self.sandbox, row.id).await.is_ok() {
                    Delivery::Settled
                } else {
                    Delivery::Retry
                }
            }
            Err(Error::Closed | Error::Transport(_)) => Delivery::Closed,
            Err(Error::Store(_)) => Delivery::Retry,
            Err(_) => {
                tracing::warn!(sandbox_id = %self.sandbox, row_id = row.id, "cannot send runner command");
                Delivery::Settled
            }
        }
    }
}
