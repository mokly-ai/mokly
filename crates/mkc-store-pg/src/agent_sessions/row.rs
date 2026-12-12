//! Diesel records and typed conversions for session metadata.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Nullable, Text, Timestamptz};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{
    AgentSession, SessionActivity, SessionActor, SessionStart,
};
use mkc_store_interface::error::{Error, Result};
use uuid::Uuid;

#[derive(QueryableByName)]
pub(super) struct Row {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    agent_branch_id: Uuid,
    #[diesel(sql_type = Text)]
    agent: String,
    #[diesel(sql_type = sql_types::Uuid)]
    starter_id: Uuid,
    #[diesel(sql_type = Text)]
    starter_name: String,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
    #[diesel(sql_type = Nullable<Text>)]
    title: Option<String>,
    #[diesel(sql_type = BigInt)]
    last_sequence: i64,
    #[diesel(sql_type = Text)]
    branch: String,
    #[diesel(sql_type = Text)]
    activity: String,
    #[diesel(sql_type = Nullable<Text>)]
    latest_turn_login_id: Option<String>,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/agent_sessions] inconsistent session record")]
pub(super) struct InvalidRecord;

impl Row {
    pub(super) fn dto(self) -> Result<AgentSession> {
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
            branch: self.branch,
            title: self.title,
            last_sequence: self.last_sequence,
            activity: match self.activity.as_str() {
                "idle" => SessionActivity::Idle,
                "waiting" => SessionActivity::Waiting,
                "running" => SessionActivity::Running,
                "stopping" => SessionActivity::Stopping,
                _ => return Err(Error::internal(InvalidRecord)),
            },
            latest_turn_login_id: self.latest_turn_login_id,
        })
    }
}

pub(crate) fn agent_column(agent: SessionAgent) -> &'static str {
    match agent {
        SessionAgent::Claude => "claude",
    }
}
