//! The Diesel row of a sandbox record and its typed record.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandboxes::{BranchSandbox, SandboxEnd, SandboxJob};
use mkc_store_interface::error::{Error, Result};
use uuid::Uuid;

use super::columns::{self, InvalidSandbox};

/// Every column of a record, for typed reads and for `RETURNING` lists.
#[derive(Queryable, QueryableByName, Selectable)]
#[diesel(table_name = agent_branch_sandboxes)]
pub(super) struct Row {
    id: Uuid,
    project_id: Uuid,
    agent_branch_id: Uuid,
    state: String,
    setup: String,
    restart: bool,
    trigger_session_id: Uuid,
    operation_id: Uuid,
    provider_ref: Option<String>,
    created_at: DateTime<Utc>,
    unpaused_at: Option<DateTime<Utc>>,
    reader_at: Option<DateTime<Utc>>,
    renewed_at: Option<DateTime<Utc>>,
    ended_at: Option<DateTime<Utc>>,
    end_cause: Option<String>,
    job: Option<String>,
    job_id: Option<Uuid>,
    job_claimed_until: Option<DateTime<Utc>>,
    job_attempts: i32,
}

impl Row {
    pub(super) fn dto(self) -> Result<BranchSandbox> {
        let end = match (self.ended_at, self.end_cause) {
            (None, None) => None,
            (Some(at), Some(cause)) => Some(SandboxEnd {
                at,
                cause: columns::cause(&cause)?,
            }),
            _ => return Err(Error::internal(InvalidSandbox)),
        };
        let job = match (self.job, self.job_id) {
            (None, None) => None,
            (Some(kind), Some(id)) => Some(SandboxJob {
                kind: columns::job(&kind)?,
                id,
                claimed_until: self.job_claimed_until,
                attempts: self.job_attempts,
            }),
            _ => return Err(Error::internal(InvalidSandbox)),
        };
        Ok(BranchSandbox {
            id: self.id,
            project_id: self.project_id.into(),
            agent_branch_id: self.agent_branch_id,
            state: columns::state(&self.state)?,
            setup: columns::setup(&self.setup)?,
            restart: self.restart,
            trigger_session_id: self.trigger_session_id,
            operation_id: self.operation_id,
            provider_ref: self.provider_ref,
            created_at: self.created_at,
            unpaused_at: self.unpaused_at,
            reader_at: self.reader_at,
            renewed_at: self.renewed_at,
            end,
            job,
        })
    }
}
