//! Runner protocol commands for a session's main thread.

use mkc_domain::values::{AgentEffort, AgentModel, SessionAgent};
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::error::{ErrorResultExt, Result};
use runner_protocol::credentials::TurnCredential;
use runner_protocol::ids::{CommandId, MessageId, ThreadId, TurnId};
use runner_protocol::turns::{
    Agent, AgentChoice, CommitAuthor, Effort, MessageCommand, TurnCommand, TurnControl, UserMessage,
};
use uuid::Uuid;

use crate::agent_runners::TurnRunnerCommand;

const BASE_INSTRUCTIONS: &str = include_str!("base_instructions.txt");

/// A main thread and the turn targeted by its commands.
pub(super) struct TurnCommands {
    pub(super) session: Uuid,
    pub(super) turn: Uuid,
}

impl TurnCommands {
    pub(super) fn start(
        &self,
        agent: SessionAgent,
        first: &SessionMessage,
        credential: TurnCredential,
        author: Option<CommitAuthor>,
    ) -> Result<TurnRunnerCommand> {
        let control = self.control(format!("turn-{}", self.turn))?;
        Ok(TurnRunnerCommand::Turn(Box::new(TurnCommand {
            command_id: control.command_id,
            thread_id: control.thread_id,
            turn_id: control.turn_id,
            choice: choice(agent, first.model, first.effort),
            message: user_message(first)?,
            credential,
            attachments: None,
            instructions: Some(BASE_INSTRUCTIONS.to_owned()),
            commit_author: author,
            mcp_servers: None,
            notices: None,
        })))
    }

    pub(super) fn message(&self, message: &SessionMessage) -> Result<TurnRunnerCommand> {
        let control = self.control(format!("message-{}-{}", message.id, self.turn))?;
        Ok(TurnRunnerCommand::Message(MessageCommand {
            command_id: control.command_id,
            thread_id: control.thread_id,
            turn_id: control.turn_id,
            message: user_message(message)?,
            attachments: None,
        }))
    }

    pub(super) fn stop(&self) -> Result<TurnRunnerCommand> {
        Ok(TurnRunnerCommand::Stop(
            self.control(format!("stop-{}", self.turn))?,
        ))
    }

    fn control(&self, command: String) -> Result<TurnControl> {
        Ok(TurnControl {
            command_id: CommandId::new(command).context("build runner command ID")?,
            thread_id: ThreadId::new(self.session.to_string()).context("build runner thread ID")?,
            turn_id: TurnId::new(self.turn.to_string()).context("build runner turn ID")?,
        })
    }
}

fn user_message(message: &SessionMessage) -> Result<UserMessage> {
    Ok(UserMessage {
        id: MessageId::new(message.id.to_string()).context("build runner message ID")?,
        text: message.body.clone(),
    })
}

fn choice(agent: SessionAgent, model: AgentModel, effort: AgentEffort) -> AgentChoice {
    AgentChoice {
        agent: match agent {
            SessionAgent::Claude => Agent::Claude,
        },
        model: model.as_str().to_owned(),
        effort: match effort {
            AgentEffort::Low => Effort::Low,
            AgentEffort::Medium => Effort::Medium,
            AgentEffort::High => Effort::High,
            AgentEffort::Xhigh => Effort::Xhigh,
            AgentEffort::Max => Effort::Max,
        },
        fast: false,
    }
}

#[cfg(test)]
#[path = "_tests_/commands_tests.rs"]
mod tests;
