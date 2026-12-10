//! Projector reads and cursor claims over the durable runner receipt history.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Text};
use mkc_db::schema::agent_runner::agent_runner_receipts;
use mkc_db::schema::agent_runner_projection::{agent_runner_child_threads, agent_runner_cursors};
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_store_interface::agent_receipt_projection::{
    AgentReceiptProjection, ProjectionTurn, ReceiptCursor, RunnerChildThread, RunnerReceipt,
    RunnerReceiptJson,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_runner_commands;
use crate::queries::PgQueries;

use super::projection_writes;

#[derive(QueryableByName)]
struct Runner {
    #[diesel(sql_type = Bytea)]
    runner_id: Vec<u8>,
}

#[derive(QueryableByName)]
struct Sandbox {
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    branch_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
}

impl AgentReceiptProjection for PgQueries<'_> {
    fn runners_with_pending_receipts(&mut self) -> Result<Vec<Vec<u8>>> {
        Ok(diesel::sql_query(
            "SELECT s.runner_id FROM agent_runner_states s
             LEFT JOIN agent_runner_cursors c ON c.runner_id = s.runner_id
             WHERE EXISTS (
                 SELECT 1 FROM agent_runner_receipts r
                 WHERE r.runner_id = s.runner_id AND r.id > COALESCE(c.receipt_id, 0)
             )
             ORDER BY s.runner_id",
        )
        .load::<Runner>(self.connection)
        .context("find runners with pending receipts")?
        .into_iter()
        .map(|row| row.runner_id)
        .collect())
    }

    fn claim_runner_receipt_cursor(&mut self, runner: &[u8]) -> Result<Option<ReceiptCursor>> {
        let sandbox = diesel::sql_query(
            "SELECT s.id AS sandbox_id, s.agent_branch_id AS branch_id, s.project_id
             FROM agent_runner_states r
             JOIN agent_branch_sandboxes s ON s.id = r.sandbox_id
             WHERE r.runner_id = $1 FOR NO KEY UPDATE OF s SKIP LOCKED",
        )
        .bind::<Bytea, _>(runner)
        .get_result::<Sandbox>(self.connection)
        .optional()
        .context("lock the receipt runner's sandbox")?;
        let Some(sandbox) = sandbox else {
            return Ok(None);
        };
        diesel::sql_query(
            "INSERT INTO agent_runner_cursors (runner_id)
             SELECT $1 WHERE NOT EXISTS (
                 SELECT 1 FROM agent_runner_cursors WHERE runner_id = $1
             )
             ON CONFLICT (runner_id) DO NOTHING",
        )
        .bind::<Bytea, _>(runner)
        .execute(self.connection)
        .context("reserve runner receipt cursor")?;
        let receipt = agent_runner_cursors::table
            .find(runner)
            .select(agent_runner_cursors::receipt_id)
            .for_update()
            .skip_locked()
            .first::<i64>(self.connection)
            .optional()
            .context("claim runner receipt cursor")?;
        Ok(receipt.map(|receipt_id| ReceiptCursor {
            receipt_id,
            sandbox_id: sandbox.sandbox_id,
            branch_id: sandbox.branch_id,
            project_id: sandbox.project_id.into(),
        }))
    }

    fn runner_receipts_after(
        &mut self,
        runner: &[u8],
        after: i64,
        limit: i64,
    ) -> Result<Vec<RunnerReceipt>> {
        Ok(agent_runner_receipts::table
            .filter(agent_runner_receipts::runner_id.eq(runner))
            .filter(agent_runner_receipts::id.gt(after))
            .order(agent_runner_receipts::id)
            .limit(limit)
            .select((
                agent_runner_receipts::id,
                diesel::dsl::sql::<Text>("receipt::text"),
            ))
            .load::<(i64, String)>(self.connection)
            .context("read pending runner receipts")?
            .into_iter()
            .map(|(id, json)| RunnerReceipt {
                id,
                json: RunnerReceiptJson(json),
            })
            .collect())
    }

    fn advance_runner_receipt_cursor(&mut self, runner: &[u8], receipt: i64) -> Result<()> {
        diesel::update(
            agent_runner_cursors::table
                .find(runner)
                .filter(agent_runner_cursors::receipt_id.lt(receipt)),
        )
        .set(agent_runner_cursors::receipt_id.eq(receipt))
        .execute(self.connection)
        .context("advance runner receipt cursor")?;
        Ok(())
    }

    fn agent_branch_session_ids(&mut self, branch: Uuid) -> Result<Vec<Uuid>> {
        agent_sessions::table
            .filter(agent_sessions::agent_branch_id.eq(branch))
            .select(agent_sessions::id)
            .order(agent_sessions::id)
            .load(self.connection)
            .context("read the receipt branch's sessions")
    }

    fn runner_child_threads(&mut self, runner: &[u8]) -> Result<Vec<RunnerChildThread>> {
        read_children(self.connection, runner)
    }

    fn insert_runner_child_thread(
        &mut self,
        runner: &[u8],
        child: &RunnerChildThread,
    ) -> Result<()> {
        projection_writes::insert_child(self.connection, runner, child)
    }

    fn delete_projected_runner_commands(
        &mut self,
        sandbox: Uuid,
        ended_turns: &[String],
        refused_commands: &[String],
    ) -> Result<()> {
        agent_runner_commands::delete_matched(
            self.connection,
            sandbox,
            ended_turns,
            refused_commands,
        )
    }

    fn lock_agent_projection_turns(
        &mut self,
        sandbox: Uuid,
        turns: &[Uuid],
    ) -> Result<Vec<ProjectionTurn>> {
        projection_writes::lock_turns(self.connection, sandbox, turns)
    }

    fn set_agent_branch_commits(
        &mut self,
        branch: Uuid,
        sandbox: Uuid,
        commits: i64,
    ) -> Result<bool> {
        let changed = diesel::sql_query(
            "UPDATE agent_branches b SET commits = $3 WHERE b.id = $1 AND b.commits <> $3
             AND EXISTS (
                 SELECT 1 FROM agent_branch_sandboxes s
                 WHERE s.agent_branch_id = b.id AND s.id = $2 AND s.state <> 'ended'
             )",
        )
        .bind::<sql_types::Uuid, _>(branch)
        .bind::<sql_types::Uuid, _>(sandbox)
        .bind::<BigInt, _>(commits)
        .execute(self.connection)
        .context("record commits of the current branch sandbox")?;
        Ok(changed == 1)
    }

    fn release_unused_agent_messages(
        &mut self,
        session: Uuid,
        turn: Uuid,
        consumed: &[Uuid],
        dropped_at: Option<DateTime<Utc>>,
    ) -> Result<usize> {
        projection_writes::release_unused(self.connection, session, turn, consumed, dropped_at)
    }

    fn wait_again_agent_message(
        &mut self,
        session: Uuid,
        message: Uuid,
        turn: Uuid,
    ) -> Result<bool> {
        projection_writes::wait_again(self.connection, session, message, turn)
    }
}

fn read_children(connection: &mut PgConnection, runner: &[u8]) -> Result<Vec<RunnerChildThread>> {
    Ok(agent_runner_child_threads::table
        .filter(agent_runner_child_threads::runner_id.eq(runner))
        .select((
            agent_runner_child_threads::stream_id,
            agent_runner_child_threads::thread_id,
            agent_runner_child_threads::parent_thread,
            agent_runner_child_threads::session_id,
            agent_runner_child_threads::session_turn_id,
        ))
        .load::<(String, String, String, Uuid, Uuid)>(connection)
        .context("read the runner's child threads")?
        .into_iter()
        .map(
            |(stream_id, thread_id, parent_thread, session_id, session_turn_id)| {
                RunnerChildThread {
                    stream_id,
                    thread_id,
                    parent_thread,
                    session_id,
                    session_turn_id,
                }
            },
        )
        .collect())
}
