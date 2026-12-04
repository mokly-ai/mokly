//! Diesel records and typed conversions for session metadata.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{AgentSession, SessionActor, SessionStart};
use mkc_store_interface::error::{Error, Result};
use uuid::Uuid;

#[derive(Queryable, Selectable)]
#[diesel(table_name = agent_sessions)]
pub(super) struct Row {
    id: Uuid,
    project_id: Uuid,
    agent_branch_id: Uuid,
    agent: String,
    starter_id: Uuid,
    starter_name: String,
    created_at: DateTime<Utc>,
    title: Option<String>,
    last_sequence: i64,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_sessions] inconsistent session record")]
pub(super) struct InvalidRecord;

impl Row {
    pub(super) fn dto(self, branch: String) -> Result<AgentSession> {
        Ok(AgentSession {
            start: SessionStart {
                id: self.id,
                project_id: self.project_id.into(),
                agent_branch_id: self.agent_branch_id,
                agent: match self.agent.as_str() {
                    "claude" => SessionAgent::Claude,
                    _ => return Err(Error::internal(InvalidRecord)),
                },
                starter: SessionActor {
                    id: self.starter_id.into(),
                    name: self.starter_name,
                },
                created_at: self.created_at,
            },
            branch,
            title: self.title,
            last_sequence: self.last_sequence,
        })
    }
}

pub(super) fn agent_column(agent: SessionAgent) -> &'static str {
    match agent {
        SessionAgent::Claude => "claude",
    }
}
