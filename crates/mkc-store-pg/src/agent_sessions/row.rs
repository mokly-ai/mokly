//! Diesel records and typed conversions for session metadata.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::values::{SessionAgent, SessionEndCause};
use mkc_store_interface::agent_sessions::{AgentSession, SessionActor, SessionEnd, SessionStart};
use mkc_store_interface::error::{Error, Result};
use uuid::Uuid;

#[derive(Queryable, QueryableByName, Selectable)]
#[diesel(table_name = agent_sessions)]
pub(super) struct Row {
    id: Uuid,
    project_id: Uuid,
    branch: String,
    start_commit: String,
    start_publication_id: Uuid,
    agent: String,
    starter_id: Uuid,
    starter_name: String,
    created_at: DateTime<Utc>,
    ended_at: Option<DateTime<Utc>>,
    end_cause: Option<String>,
    ended_by_id: Option<Uuid>,
    ended_by_name: Option<String>,
    last_sequence: i64,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_sessions] inconsistent session record")]
pub(super) struct InvalidRecord;

impl Row {
    pub(super) fn dto(self) -> Result<AgentSession> {
        let actor = actor(self.ended_by_id, self.ended_by_name)?;
        let end = match (self.ended_at, self.end_cause.as_deref(), actor) {
            (Some(at), Some(cause), actor) => Some(SessionEnd {
                at,
                cause: end_cause(cause)?,
                actor,
            }),
            (None, None, None) => None,
            _ => return Err(Error::internal(InvalidRecord)),
        };
        Ok(AgentSession {
            start: SessionStart {
                id: self.id,
                project_id: self.project_id.into(),
                branch: self.branch,
                start_commit: self.start_commit,
                start_publication_id: self.start_publication_id.into(),
                agent: match self.agent.as_str() {
                    "claude" => SessionAgent::Claude,
                    "codex" => SessionAgent::Codex,
                    _ => return Err(Error::internal(InvalidRecord)),
                },
                starter: SessionActor {
                    id: self.starter_id.into(),
                    name: self.starter_name,
                },
                created_at: self.created_at,
            },
            end,
            last_sequence: self.last_sequence,
        })
    }
}

pub(super) fn actor(id: Option<Uuid>, name: Option<String>) -> Result<Option<SessionActor>> {
    match (id, name) {
        (Some(id), Some(name)) => Ok(Some(SessionActor {
            id: id.into(),
            name,
        })),
        (None, None) => Ok(None),
        _ => Err(Error::internal(InvalidRecord)),
    }
}

pub(super) fn end_cause(value: &str) -> Result<SessionEndCause> {
    match value {
        "member" => Ok(SessionEndCause::Member),
        "inactive" => Ok(SessionEndCause::Inactive),
        _ => Err(Error::internal(InvalidRecord)),
    }
}

pub(super) fn end_cause_column(cause: SessionEndCause) -> &'static str {
    match cause {
        SessionEndCause::Member => "member",
        SessionEndCause::Inactive => "inactive",
    }
}

pub(super) fn agent_column(agent: SessionAgent) -> &'static str {
    match agent {
        SessionAgent::Claude => "claude",
        SessionAgent::Codex => "codex",
    }
}
