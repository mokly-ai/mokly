//! Queue commands before taking turn and session row locks.

use std::iter::once;

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_session_events::{
    TurnEndCause, TurnEndEvent, TurnEndState, TurnEvent,
};
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::agent_turns::{RunningAgentTurn, TurnStopCause};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::model_gateway::commit_author::commit_author;
use crate::model_gateway::issuer::IssueTurn;

use super::commands::TurnCommands;
use super::service::{DatabaseAgentTurns, StartTurn};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_turns] the assigned messages changed before the turn write")]
struct MessagesChanged;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_turns] the queued command's turn changed")]
struct TurnChanged;

impl DatabaseAgentTurns {
    pub(super) fn queue_start(
        &self,
        queries: &mut dyn Queries,
        start: &StartTurn<'_>,
    ) -> Result<TurnEvent> {
        let session = start.session;
        let command = TurnCommands {
            session: session.id,
            turn: start.id,
        };
        let author = queries
            .user_github_identity(session.starter.id)
            .context("read the turn starter's GitHub identity")?
            .as_ref()
            .map(commit_author);
        self.issuer
            .issue(
                queries,
                &IssueTurn {
                    id: start.id,
                    session_id: session.id,
                    sandbox_id: start.sandbox,
                    starter: session.starter.id,
                    model: start.first.model,
                    effort: start.first.effort,
                    login: start.login,
                    started_at: start.at,
                },
                &mut |queries, credential| {
                    self.commands.queue(
                        queries,
                        start.sandbox,
                        command.start(
                            session.agent,
                            start.first,
                            credential.clone(),
                            author.clone(),
                        )?,
                    )?;
                    for message in start.later {
                        self.commands
                            .queue(queries, start.sandbox, command.message(message)?)?;
                    }
                    if start.new_session {
                        queries.insert_agent_session(session)?;
                    }
                    Ok(())
                },
            )
            .context("issue the turn credential and queue its commands")?;
        Ok(TurnEvent {
            turn_id: start.id,
            model: start.first.model,
            effort: start.first.effort,
            message_ids: once(start.first.id)
                .chain(start.later.iter().map(|message| message.id))
                .collect(),
        })
    }

    pub(super) fn queue_steer(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        message: &SessionMessage,
        at: DateTime<Utc>,
    ) -> Result<()> {
        let command = TurnCommands {
            session: turn.session_id,
            turn: turn.id,
        };
        self.commands
            .queue(
                queries,
                turn.sandbox_id,
                command.message(message).context("build steering command")?,
            )
            .context("queue steering command")?;
        let locked = queries
            .lock_running_agent_turn(turn.id, at)
            .context("lock the steered turn")?;
        if locked != Some(turn) || turn.stop_cause.is_some() {
            return Err(ApiError::internal(TurnChanged));
        }
        Ok(())
    }

    pub(super) fn queue_stop(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        cause: TurnStopCause,
    ) -> Result<bool> {
        if turn.stop_cause.is_some() {
            return Ok(false);
        }
        let command = TurnCommands {
            session: turn.session_id,
            turn: turn.id,
        };
        self.commands
            .queue(
                queries,
                turn.sandbox_id,
                command.stop().context("build turn stop command")?,
            )
            .context("queue turn stop command")?;
        if !queries
            .set_agent_turn_stop_cause(turn.id, cause)
            .context("set the turn's first stop cause")?
        {
            return Err(ApiError::internal(TurnChanged));
        }
        Ok(true)
    }
}

pub(super) fn end(
    queries: &mut dyn Queries,
    turn: Uuid,
    cause: TurnEndCause,
    at: DateTime<Utc>,
) -> Result<bool> {
    let Some(ended) = queries
        .end_agent_turn(turn, at)
        .context("record API turn end")?
    else {
        return Ok(false);
    };
    let duration_ms = at
        .signed_duration_since(ended.started_at)
        .num_milliseconds()
        .max(0) as u64;
    queries
        .append_agent_session_event(
            ended.session_id,
            at,
            &SessionEventKind::TurnEnd(TurnEndEvent {
                turn_id: turn.to_string(),
                thread: None,
                state: TurnEndState::Stopped,
                cause: Some(cause),
                duration_ms,
                files: Vec::new(),
                omitted_file_count: 0,
                files_unavailable: true,
                error: None,
                end_reason: None,
            }),
        )
        .context("store the API turn end event")?;
    Ok(true)
}

pub(super) fn record_start(
    queries: &mut dyn Queries,
    session: Uuid,
    at: DateTime<Utc>,
    turn: TurnEvent,
) -> Result<()> {
    assign(queries, session, &turn.message_ids, turn.turn_id)?;
    queries
        .append_agent_session_event(session, at, &SessionEventKind::Turn(turn))
        .context("store agent turn start event")?;
    Ok(())
}

pub(crate) fn assign(
    queries: &mut dyn Queries,
    session: Uuid,
    messages: &[Uuid],
    turn: Uuid,
) -> Result<()> {
    let assigned = queries
        .assign_agent_session_messages(session, messages, turn)
        .context("assign the turn's messages")?;
    if assigned != messages.len() {
        return Err(ApiError::internal(MessagesChanged));
    }
    Ok(())
}
