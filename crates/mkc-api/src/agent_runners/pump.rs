//! Deliver a sandbox's waiting commands on one runner channel.

use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_receiver::Error;
use tokio::sync::Notify;
use tokio::time;
use uuid::Uuid;

use super::queue::CommandQueue;
use super::seal::CommandSeal;
use super::sender::RunnerSender;

const FIRST_RETRY: Duration = Duration::from_secs(1);
const MAX_RETRY: Duration = Duration::from_secs(30);

pub(super) struct CommandPump {
    pub(super) sandbox: Uuid,
    pub(super) queue: Arc<dyn CommandQueue>,
    pub(super) seal: Arc<dyn CommandSeal>,
    pub(super) sender: Arc<dyn RunnerSender>,
}

enum Round {
    Complete,
    Retry,
    Closed,
}

impl CommandPump {
    pub(super) async fn run(&self, wake: &Notify) {
        let mut sent = HashSet::new();
        let mut retry = FIRST_RETRY;
        loop {
            match self.round(&mut sent).await {
                Round::Complete => {
                    retry = FIRST_RETRY;
                    wake.notified().await;
                }
                Round::Retry => {
                    tokio::select! {
                        () = wake.notified() => {}
                        () = time::sleep(retry) => {}
                    }
                    retry = (retry * 2).min(MAX_RETRY);
                }
                Round::Closed => return,
            }
        }
    }

    async fn round(&self, sent: &mut HashSet<i64>) -> Round {
        let Ok(waiting) = self.queue.waiting(self.sandbox).await else {
            return Round::Retry;
        };
        sent.retain(|id| waiting.binary_search_by_key(id, |row| row.id).is_ok());
        for row in waiting {
            if sent.contains(&row.id) {
                continue;
            }
            match self.deliver(&row).await {
                Round::Complete => {
                    sent.insert(row.id);
                }
                outcome => return outcome,
            }
        }
        Round::Complete
    }

    async fn deliver(&self, row: &QueuedRunnerCommand) -> Round {
        let Some(command) = self.seal.open(row) else {
            tracing::warn!(sandbox_id = %self.sandbox, row_id = row.id, "cannot open runner command");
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
