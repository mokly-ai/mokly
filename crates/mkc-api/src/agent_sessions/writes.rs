//! Transactional admission and actions that extend the durable event log.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::agent_session_events::TurnEvent;
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::agent_sessions::{
    AgentSession, SessionActor, SessionEvent, SessionEventKind,
};
use mkc_store_interface::agent_turns::TurnStopCause;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_turns::lifecycle::assign;
use crate::agent_turns::login::TurnPayer;
use crate::agent_turns::service::{AgentTurnService, SendTarget, StartTurn};
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::admission::TurnAdmission;
use super::reads::session;
use super::sandboxes::{MessageBranch, SandboxStep, SandboxTrigger};
use super::service::ProjectMember;

#[derive(Debug, thiserror::Error)]
enum InvalidWrite {
    #[error("[mkc-api/agent_sessions] the chosen turn has no admitted login")]
    MissingLogin,
    #[error("[mkc-api/agent_sessions] the assigned messages changed before the turn write")]
    MessagesChanged,
}

/// The starter's message and its admission time.
pub(super) struct Submission {
    pub(super) actor: SessionActor,
    pub(super) message: SessionMessage,
    pub(super) at: DateTime<Utc>,
}

enum Prepared {
    Wait,
    Steer(Uuid),
    Start(TurnEvent),
}

impl ProjectMember<'_> {
    /// Send a message to a running turn, start one or keep the message waiting.
    pub(super) fn send(
        &self,
        queries: &mut dyn Queries,
        id: Uuid,
        submission: &Submission,
    ) -> Result<Reply> {
        let at = submission.at;
        let row = session(queries, self.project().id, id)?;
        require_starter(&row, &submission.actor)?;
        let admission = self.admit_turn(queries)?;
        let pool = self.require_sandbox_minutes(queries, at)?;
        let trigger = SandboxTrigger {
            reader: submission.actor.id,
            session: id,
            at,
            runtime: self.runtime,
        };
        let step = SandboxStep::lock(queries, MessageBranch::Existing(row.start.agent_branch_id))?;
        let turns = self.turns()?;
        let target = turns.send_target(queries, step.running(), id, at)?;
        let admitted = match target {
            SendTarget::Steer(_) => None,
            _ => Some((
                admission,
                turns.admit_login(queries, self.turn_payer(&row), &pool, at)?,
            )),
        };
        let prepared = self.with_sandbox_step(queries, &trigger, step, |queries, _| {
            self.prepare_send(queries, turns, &row, submission, target, admitted)
        })?;
        self.lock_session(queries, id)?;
        let event = submission.append(queries, id)?;
        match prepared {
            Prepared::Wait => {}
            Prepared::Steer(turn) => {
                assign(queries, id, &[submission.message.id], turn)?;
            }
            Prepared::Start(turn) => {
                turns.record_start(queries, id, at, turn)?;
            }
        }
        Ok(Reply::created(Payload::AgentSessionEvent(event.into())))
    }

    fn prepare_send(
        &self,
        queries: &mut dyn Queries,
        turns: &dyn AgentTurnService,
        row: &AgentSession,
        submission: &Submission,
        target: SendTarget,
        admitted: Option<(TurnAdmission, TurnLogin)>,
    ) -> Result<Prepared> {
        match target {
            SendTarget::Wait => Ok(Prepared::Wait),
            SendTarget::Steer(turn) => {
                turns.steer(queries, turn, &submission.message, submission.at)?;
                Ok(Prepared::Steer(turn.id))
            }
            SendTarget::Start(sandbox) => {
                let mut waiting = queries
                    .waiting_agent_session_messages(row.start.id)
                    .context("read the messages for the new turn")?;
                waiting.push(submission.message.clone());
                let Some((first, later)) = waiting.split_first() else {
                    return Err(ApiError::internal(InvalidWrite::MessagesChanged));
                };
                let (admission, login) =
                    admitted.ok_or_else(|| ApiError::internal(InvalidWrite::MissingLogin))?;
                let started = turns.start(
                    queries,
                    &StartTurn {
                        _admission: admission,
                        id: self.runtime.id(),
                        sandbox,
                        session: &row.start,
                        new_session: false,
                        at: submission.at,
                        login,
                        first,
                        later,
                    },
                )?;
                Ok(Prepared::Start(started))
            }
        }
    }

    pub(super) fn stop(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        id: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Reply> {
        let row = session(queries, self.project().id, id)?;
        require_starter(&row, actor)?;
        self.lock_workspace(queries)?;
        let current = queries
            .lock_agent_branch_sandbox(row.start.agent_branch_id)
            .context("lock the sandbox for Stop")?;
        let mut stopped = false;
        if let (Some(record), Some(turns)) = (current, self.turns)
            && let Some(turn) = queries
                .running_agent_turn(id, at)
                .context("read the turn to stop")?
            && turn.sandbox_id == record.id
        {
            stopped = turns.stop(queries, turn, TurnStopCause::Member)?;
        }
        self.lock_session(queries, id)?;
        let dropped = queries
            .drop_waiting_agent_session_messages(id, at)
            .context("drop the session's waiting messages")?;
        if stopped || dropped > 0 {
            queries
                .append_agent_session_event(
                    id,
                    at,
                    &SessionEventKind::Stop {
                        actor: actor.clone(),
                    },
                )
                .context("record agent session stop")?;
        }
        Ok(Reply::empty())
    }

    fn lock_session(&self, queries: &mut dyn Queries, id: Uuid) -> Result<()> {
        if queries
            .lock_agent_session(self.project().id, id)
            .context("lock agent session")?
        {
            Ok(())
        } else {
            Err(ApiError::NotFound)
        }
    }

    fn turn_payer(&self, row: &AgentSession) -> TurnPayer {
        TurnPayer {
            workspace: self.project().organization_id,
            starter: row.start.starter.id,
            agent: row.start.agent,
        }
    }
}

impl Submission {
    pub(super) fn append(&self, queries: &mut dyn Queries, session: Uuid) -> Result<SessionEvent> {
        queries
            .append_agent_session_event(
                session,
                self.at,
                &SessionEventKind::Message {
                    actor: self.actor.clone(),
                    message_id: self.message.id,
                    body: self.message.body.clone(),
                    model: self.message.model,
                    effort: self.message.effort,
                },
            )
            .context("store agent session message")
    }
}

fn require_starter(row: &AgentSession, actor: &SessionActor) -> Result<()> {
    if row.start.starter.id == actor.id {
        Ok(())
    } else {
        Err(ApiError::PermissionDenied)
    }
}

#[cfg(test)]
#[path = "_tests_/turn_write_tests.rs"]
mod tests;
