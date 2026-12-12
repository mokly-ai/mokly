//! The command sender of an accepted runner channel.

use async_trait::async_trait;
use futures_util::future::BoxFuture;
use runner_protocol::commands::Command;
use runner_protocol::ids::CommandId;
use runner_protocol::secrets::SecretRequest;
use runner_receiver::{CommandSender, Error};

/// Send commands over a runner channel.
#[cfg_attr(test, unimock::unimock(api = RunnerSenderMock))]
#[async_trait]
pub(super) trait RunnerSender: Send + Sync {
    /// Send a command with the receiver's admission rules.
    fn send(&self, command: Command) -> BoxFuture<'_, Result<(), Error>>;

    /// Deny a committed secret request.
    async fn deny_secret(
        &self,
        command_id: CommandId,
        request: &SecretRequest,
    ) -> Result<(), Error>;
}

#[async_trait]
impl RunnerSender for CommandSender {
    fn send(&self, command: Command) -> BoxFuture<'_, Result<(), Error>> {
        Box::pin(self.send(command))
    }

    async fn deny_secret(
        &self,
        command_id: CommandId,
        request: &SecretRequest,
    ) -> Result<(), Error> {
        self.deny_secrets(command_id, request, None).await
    }
}
