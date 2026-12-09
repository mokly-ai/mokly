//! The command sender of an accepted runner channel.

use async_trait::async_trait;
use runner_protocol::commands::Command;
use runner_protocol::ids::CommandId;
use runner_protocol::secrets::SecretRequest;
use runner_receiver::{CommandSender, Error};

#[cfg_attr(test, unimock::unimock(api = RunnerSenderMock))]
#[async_trait]
pub(super) trait RunnerSender: Send + Sync {
    async fn send(&self, command: Command) -> Result<(), Error>;
    async fn deny_secret(
        &self,
        command_id: CommandId,
        request: &SecretRequest,
    ) -> Result<(), Error>;
}

#[async_trait]
impl RunnerSender for CommandSender {
    async fn send(&self, command: Command) -> Result<(), Error> {
        self.send(command).await
    }

    async fn deny_secret(
        &self,
        command_id: CommandId,
        request: &SecretRequest,
    ) -> Result<(), Error> {
        self.deny_secrets(command_id, request, None).await
    }
}
