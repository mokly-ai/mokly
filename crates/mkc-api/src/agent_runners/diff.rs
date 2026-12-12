//! Track file diff reads on the runner channel that sent their commands.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::files::reads::{FileDiff, FileDiffOutcome, FileDiffReply};
use runner_protocol::ids::CommandId;
use runner_receiver::Error;
use tokio::sync::oneshot;
use tokio::time;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::connect::link::{RunnerDiffError, RunnerDiffRequest};

use super::sender::RunnerSender;

const DIFF_TIMEOUT: Duration = Duration::from_secs(10);

/// Open runner channels on this replica, indexed by link ID.
#[derive(Default)]
pub(super) struct RunnerDiffChannels {
    channels: Mutex<HashMap<Uuid, Arc<Channel>>>,
}

impl RunnerDiffChannels {
    /// Register a channel once the receiver has accepted it.
    pub(super) fn register(
        self: &Arc<Self>,
        link_id: Uuid,
        sender: Arc<dyn RunnerSender>,
    ) -> Registration {
        let channel = Arc::new(Channel {
            sender,
            replies: Mutex::default(),
            closed: CancellationToken::new(),
        });
        self.channels().insert(link_id, channel.clone());
        Registration {
            registry: self.clone(),
            link_id,
            channel,
        }
    }

    /// Ask the current runner channel for a diff.
    pub(super) async fn diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> Result<FileDiffOutcome, RunnerDiffError> {
        let channel = self.channels().get(&link_id).cloned();
        channel.ok_or(RunnerDiffError::Offline)?.diff(request).await
    }

    fn channels(&self) -> MutexGuard<'_, HashMap<Uuid, Arc<Channel>>> {
        self.channels.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Keep the channel registered while its receiver runs.
pub(super) struct Registration {
    registry: Arc<RunnerDiffChannels>,
    link_id: Uuid,
    channel: Arc<Channel>,
}

impl Registration {
    /// Deliver a reply only to the read of this channel with the same command ID.
    pub(super) fn reply(&self, reply: FileDiffReply) {
        let pending = self.channel.replies().remove(&reply.command_id);
        if let Some(pending) = pending {
            let mut result = reply.result;
            if let FileDiffOutcome::Success { diff, .. } = &mut result {
                diff.old_content = None;
                diff.new_content = None;
            }
            let _ = pending.send(result);
        }
    }
}

impl Drop for Registration {
    fn drop(&mut self) {
        {
            let mut channels = self.registry.channels();
            if channels
                .get(&self.link_id)
                .is_some_and(|current| Arc::ptr_eq(current, &self.channel))
            {
                channels.remove(&self.link_id);
            }
        }
        self.channel.closed.cancel();
    }
}

struct Channel {
    sender: Arc<dyn RunnerSender>,
    replies: Mutex<HashMap<CommandId, oneshot::Sender<FileDiffOutcome>>>,
    closed: CancellationToken,
}

impl Channel {
    async fn diff(&self, request: RunnerDiffRequest) -> Result<FileDiffOutcome, RunnerDiffError> {
        let Ok(command_id) = CommandId::new(format!("diff-{}", Uuid::now_v7())) else {
            return Err(RunnerDiffError::Failed);
        };
        let (send, reply) = oneshot::channel();
        self.replies().insert(command_id.clone(), send);
        let _pending = Pending {
            channel: self,
            command_id: command_id.clone(),
        };
        let command = Command::Builtin(BuiltinCommand::FileDiff(FileDiff {
            command_id,
            root_id: request.root_id,
            path: request.path,
            base_branch: None,
        }));
        let exchange = async {
            match self.sender.send(command).await {
                Ok(()) => reply.await.ok().ok_or(RunnerDiffError::Offline),
                Err(Error::Closed | Error::Transport(_)) => Err(RunnerDiffError::Offline),
                Err(error) => {
                    tracing::warn!(%error, "send runner diff command failed");
                    Err(RunnerDiffError::Failed)
                }
            }
        };
        tokio::select! {
            biased;
            () = self.closed.cancelled() => Err(RunnerDiffError::Offline),
            outcome = time::timeout(DIFF_TIMEOUT, exchange) => {
                outcome.unwrap_or(Err(RunnerDiffError::Timeout))
            }
        }
    }

    fn replies(&self) -> MutexGuard<'_, HashMap<CommandId, oneshot::Sender<FileDiffOutcome>>> {
        self.replies.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Clear a pending reply even when its caller drops the read future.
struct Pending<'a> {
    channel: &'a Channel,
    command_id: CommandId,
}

impl Drop for Pending<'_> {
    fn drop(&mut self) {
        self.channel.replies().remove(&self.command_id);
    }
}

#[cfg(test)]
#[path = "_tests_/diff_tests.rs"]
mod tests;
