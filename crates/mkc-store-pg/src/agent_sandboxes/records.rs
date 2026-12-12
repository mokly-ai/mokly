//! The record queries of the API's start, send, reader and connect exchange transactions.

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Nullable, Text, Timestamptz};
use diesel::upsert::DecoratableTarget;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_receipt_projection::AgentReceiptProjection;
use mkc_store_interface::agent_sandboxes::{
    AgentSandboxes, BranchSandbox, NewBranchSandbox, SandboxBinding, SandboxResume, UnpausedSandbox,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::row::Row;
use super::{activity, intervals};

/// The states in which a record is unpaused.
pub(super) const UNPAUSED: [&str; 2] = ["starting", "running"];

/// The predicate of the partial unique index `agent_branch_sandboxes_current`. It must be a
/// literal: Postgres matches a conflict target to the index only by a predicate that it can prove,
/// which a bound parameter of a generic plan is not.
const CURRENT_RECORD: &str = "state <> 'ended'";

/// The connect exchange's view of a record and its branch.
#[derive(QueryableByName)]
struct BindingRow {
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Text)]
    branch: String,
    #[diesel(sql_type = Bool)]
    ended: bool,
}

diesel::define_sql_function! {
    /// The later of a stored time and a new one. Postgres ignores a null argument, so a time that
    /// was never set takes the new one.
    #[sql_name = "GREATEST"]
    fn later(stored: Nullable<Timestamptz>, new: Timestamptz) -> Nullable<Timestamptz>;
}

impl AgentSandboxes for PgQueries<'_> {
    fn insert_agent_branch_sandbox(&mut self, sandbox: &NewBranchSandbox) -> Result<bool> {
        let inserted = diesel::insert_into(agent_branch_sandboxes::table)
            .values((
                agent_branch_sandboxes::id.eq(sandbox.id),
                agent_branch_sandboxes::project_id.eq(sandbox.project_id.0),
                agent_branch_sandboxes::agent_branch_id.eq(sandbox.agent_branch_id),
                agent_branch_sandboxes::state.eq("starting"),
                agent_branch_sandboxes::setup.eq("cloning"),
                agent_branch_sandboxes::restart.eq(sandbox.restart),
                agent_branch_sandboxes::trigger_session_id.eq(sandbox.trigger_session_id),
                agent_branch_sandboxes::operation_id.eq(sandbox.operation_id),
                agent_branch_sandboxes::created_at.eq(sandbox.at),
                agent_branch_sandboxes::unpaused_at.eq(sandbox.at),
                agent_branch_sandboxes::job.eq("create"),
                agent_branch_sandboxes::job_id.eq(sandbox.job_id),
            ))
            .on_conflict(agent_branch_sandboxes::agent_branch_id)
            .filter_target(sql::<Bool>(CURRENT_RECORD))
            .do_nothing()
            .execute(self.connection)
            .context("insert a branch sandbox record")?;
        if inserted == 0 {
            return Ok(false);
        }
        intervals::open(self, sandbox.interval_id, sandbox.id, sandbox.at)?;
        self.set_agent_branch_commits(sandbox.agent_branch_id, sandbox.id, 0)?;
        Ok(true)
    }

    fn lock_agent_branch_sandbox(&mut self, branch: Uuid) -> Result<Option<BranchSandbox>> {
        agent_branch_sandboxes::table
            .filter(agent_branch_sandboxes::agent_branch_id.eq(branch))
            .filter(agent_branch_sandboxes::state.ne("ended"))
            .select(Row::as_select())
            .for_update()
            .first::<Row>(self.connection)
            .optional()
            .context("lock the current sandbox record of a branch")?
            .map(Row::dto)
            .transpose()
    }

    fn lock_agent_sandbox_record(&mut self, sandbox: Uuid) -> Result<bool> {
        Ok(agent_branch_sandboxes::table
            .find(sandbox)
            .select(agent_branch_sandboxes::id)
            .for_update()
            .first::<Uuid>(self.connection)
            .optional()
            .context("lock the named sandbox record")?
            .is_some())
    }

    fn lock_unpaused_agent_sandboxes(
        &mut self,
        workspace: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<Vec<UnpausedSandbox>> {
        activity::lock_unpaused(self, workspace, now)
    }

    fn pause_agent_branch_sandbox(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        job: Uuid,
    ) -> Result<bool> {
        let changed = diesel::update(
            agent_branch_sandboxes::table
                .find(id)
                .filter(agent_branch_sandboxes::state.eq_any(UNPAUSED)),
        )
        .set((
            agent_branch_sandboxes::state.eq("paused"),
            agent_branch_sandboxes::unpaused_at.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::reader_at.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job.eq("pause"),
            agent_branch_sandboxes::job_id.eq(job),
            agent_branch_sandboxes::job_claimed_until.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job_attempts.eq(0),
        ))
        .execute(self.connection)
        .context("pause a branch sandbox record")?;
        if changed == 0 {
            return Ok(false);
        }
        intervals::close(self, id, at)?;
        Ok(true)
    }

    fn resume_agent_branch_sandbox(&mut self, resume: &SandboxResume) -> Result<bool> {
        let changed = diesel::update(
            agent_branch_sandboxes::table
                .find(resume.id)
                .filter(agent_branch_sandboxes::state.eq("paused")),
        )
        .set((
            agent_branch_sandboxes::state.eq("starting"),
            agent_branch_sandboxes::unpaused_at.eq(resume.at),
            agent_branch_sandboxes::trigger_session_id.eq(resume.trigger_session_id),
            agent_branch_sandboxes::job.eq(sql::<Nullable<Text>>(
                "CASE WHEN setup = 'done' THEN 'resume' ELSE 'create' END",
            )),
            agent_branch_sandboxes::job_id.eq(resume.job_id),
            agent_branch_sandboxes::job_claimed_until.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job_attempts.eq(0),
        ))
        .execute(self.connection)
        .context("resume a branch sandbox record")?;
        if changed == 0 {
            return Ok(false);
        }
        intervals::open(self, resume.interval_id, resume.id, resume.at)?;
        Ok(true)
    }

    fn record_agent_sandbox_reader(&mut self, branch: Uuid, at: DateTime<Utc>) -> Result<bool> {
        let changed = diesel::update(
            agent_branch_sandboxes::table
                .filter(agent_branch_sandboxes::agent_branch_id.eq(branch))
                .filter(agent_branch_sandboxes::state.eq_any(UNPAUSED)),
        )
        .set(agent_branch_sandboxes::reader_at.eq(later(agent_branch_sandboxes::reader_at, at)))
        .execute(self.connection)
        .context("record a reader of a branch sandbox")?;
        Ok(changed == 1)
    }

    fn agent_sandbox_binding(&mut self, id: Uuid) -> Result<Option<SandboxBinding>> {
        Ok(diesel::sql_query(
            "SELECT s.project_id, b.name AS branch, s.state = 'ended' AS ended
             FROM agent_branch_sandboxes s
             JOIN agent_branches b ON b.id = s.agent_branch_id
             WHERE s.id = $1",
        )
        .bind::<sql_types::Uuid, _>(id)
        .get_result::<BindingRow>(self.connection)
        .optional()
        .context("read the connect binding of a sandbox record")?
        .map(|row| SandboxBinding {
            project_id: row.project_id.into(),
            branch: row.branch,
            ended: row.ended,
        }))
    }
}
