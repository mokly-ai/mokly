//! The worker's record queries: job claims and job writes, which hold only while the job is still
//! the record's, the end of a record with its session events and the delete of its waiting runner
//! commands, and the passes.

use chrono::{DateTime, Utc};
use diesel::dsl::{Eq, Filter, Find, sql};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Bool, Integer, Text, Timestamptz};
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_store_interface::agent_receipt_projection::AgentReceiptProjection;
use mkc_store_interface::agent_sandbox_jobs::{AgentSandboxJobs, SandboxCandidate, SandboxRenewal};
use mkc_store_interface::agent_sandboxes::{BranchSandbox, BranchSandboxSetup, SandboxEndCause};
use mkc_store_interface::agent_sessions::{AgentSessions, SessionEventKind};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_runner_commands;
use crate::queries::PgQueries;

use super::columns::{cause_column, setup_column};
use super::row::Row;
use super::{activity, intervals, passes};

/// A record while `job` is still its job.
type JobRecord =
    Filter<Find<agent_branch_sandboxes::table, Uuid>, Eq<agent_branch_sandboxes::job_id, Uuid>>;

fn of_job(id: Uuid, job: Uuid) -> JobRecord {
    agent_branch_sandboxes::table
        .find(id)
        .filter(agent_branch_sandboxes::job_id.eq(job))
}

impl AgentSandboxJobs for PgQueries<'_> {
    fn claim_agent_sandbox_jobs(
        &mut self,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<BranchSandbox>> {
        let mut claimed = diesel::sql_query(
            "UPDATE agent_branch_sandboxes
             SET job_claimed_until = $2, job_attempts = job_attempts + 1
             WHERE id IN (
                 SELECT id FROM agent_branch_sandboxes
                 WHERE job IS NOT NULL AND (job_claimed_until IS NULL OR job_claimed_until <= $1)
                 ORDER BY job_claimed_until NULLS FIRST, id
                 LIMIT $3
                 FOR UPDATE SKIP LOCKED
             )
             RETURNING *",
        )
        .bind::<Timestamptz, _>(now)
        .bind::<Timestamptz, _>(until)
        .bind::<BigInt, _>(limit)
        .load::<Row>(self.connection)
        .context("claim due sandbox jobs")?
        .into_iter()
        .map(Row::dto)
        .collect::<Result<Vec<_>>>()?;
        claimed.sort_by_key(|sandbox| sandbox.id);
        Ok(claimed)
    }

    fn extend_agent_sandbox_job(
        &mut self,
        id: Uuid,
        job: Uuid,
        until: DateTime<Utc>,
    ) -> Result<bool> {
        let changed = diesel::update(of_job(id, job))
            .set(agent_branch_sandboxes::job_claimed_until.eq(until))
            .execute(self.connection)
            .context("extend a sandbox job claim")?;
        Ok(changed == 1)
    }

    fn release_agent_sandbox_job(&mut self, id: Uuid, job: Uuid) -> Result<bool> {
        let changed = diesel::update(of_job(id, job))
            .set((
                agent_branch_sandboxes::job_claimed_until.eq(None::<DateTime<Utc>>),
                agent_branch_sandboxes::job_attempts
                    .eq(sql::<Integer>("GREATEST(job_attempts - 1, 0)")),
            ))
            .execute(self.connection)
            .context("release a sandbox job claim")?;
        Ok(changed == 1)
    }

    fn set_agent_sandbox_setup(
        &mut self,
        id: Uuid,
        job: Uuid,
        setup: BranchSandboxSetup,
    ) -> Result<bool> {
        let changed = diesel::update(of_job(id, job))
            .set(agent_branch_sandboxes::setup.eq(setup_column(setup)))
            .execute(self.connection)
            .context("set a sandbox setup step")?;
        Ok(changed == 1)
    }

    fn set_agent_sandbox_provider_ref(
        &mut self,
        id: Uuid,
        job: Uuid,
        provider_ref: &str,
    ) -> Result<bool> {
        let changed = diesel::update(of_job(id, job))
            .set(agent_branch_sandboxes::provider_ref.eq(provider_ref))
            .execute(self.connection)
            .context("set a sandbox provider reference")?;
        Ok(changed == 1)
    }

    fn finish_agent_sandbox_job(&mut self, id: Uuid, job: Uuid) -> Result<bool> {
        let changed = diesel::update(
            of_job(id, job).filter(sql::<Bool>("(state <> 'starting' OR setup = 'done')")),
        )
        .set((
            agent_branch_sandboxes::state.eq(sql::<Text>(
                "CASE WHEN state = 'starting' THEN 'running' ELSE state END",
            )),
            agent_branch_sandboxes::job.eq(None::<String>),
            agent_branch_sandboxes::job_id.eq(None::<Uuid>),
            agent_branch_sandboxes::job_claimed_until.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job_attempts.eq(0),
        ))
        .execute(self.connection)
        .context("finish a sandbox job")?;
        Ok(changed == 1)
    }

    fn end_agent_branch_sandbox(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        cause: SandboxEndCause,
        job: Uuid,
    ) -> Result<bool> {
        let changed = diesel::update(
            agent_branch_sandboxes::table
                .find(id)
                .filter(agent_branch_sandboxes::state.ne("ended")),
        )
        .set((
            agent_branch_sandboxes::state.eq("ended"),
            agent_branch_sandboxes::ended_at.eq(at),
            agent_branch_sandboxes::end_cause.eq(cause_column(cause)),
            agent_branch_sandboxes::unpaused_at.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::reader_at.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job.eq("destroy"),
            agent_branch_sandboxes::job_id.eq(job),
            agent_branch_sandboxes::job_claimed_until.eq(None::<DateTime<Utc>>),
            agent_branch_sandboxes::job_attempts.eq(0),
        ))
        .execute(self.connection)
        .context("end a branch sandbox record")?;
        if changed == 0 {
            return Ok(false);
        }
        intervals::close(self, id, at)?;
        self.lock_sandbox_receipt_runners(&[id])?;
        agent_runner_commands::delete_sandbox(self.connection, id)?;
        Ok(true)
    }

    fn append_agent_sandbox_events(
        &mut self,
        branch: Uuid,
        at: DateTime<Utc>,
        cause: SandboxEndCause,
    ) -> Result<usize> {
        let sessions = agent_sessions::table
            .filter(agent_sessions::agent_branch_id.eq(branch))
            .order(agent_sessions::id)
            .select(agent_sessions::id)
            .load::<Uuid>(self.connection)
            .context("read the sessions of a sandbox's branch")?;
        let kind = SessionEventKind::Sandbox { cause };
        for session in &sessions {
            self.append_agent_session_event(*session, at, &kind)?;
        }
        Ok(sessions.len())
    }

    fn idle_agent_sandboxes(
        &mut self,
        now: DateTime<Utc>,
        idle_since: DateTime<Utc>,
    ) -> Result<Vec<SandboxCandidate>> {
        activity::idle(self, now, idle_since)
    }

    fn offline_agent_sandboxes(&mut self, cutoff: DateTime<Utc>) -> Result<Vec<SandboxCandidate>> {
        passes::offline(self, cutoff)
    }

    fn agent_sandbox_renewals_due(&mut self, cutoff: DateTime<Utc>) -> Result<Vec<SandboxRenewal>> {
        passes::renewals_due(self, cutoff)
    }

    fn record_agent_sandbox_renewal(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        interval: Uuid,
    ) -> Result<bool> {
        passes::record_renewal(self, id, at, interval)
    }

    fn agent_sandbox_held(&mut self, id: Uuid, operation: Uuid) -> Result<bool> {
        passes::held(self, id, operation)
    }

    fn agent_branch_sandbox(&mut self, id: Uuid) -> Result<Option<BranchSandbox>> {
        passes::record(self, id)
    }
}
