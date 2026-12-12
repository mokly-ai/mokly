//! Projector reads and cursor claims over the durable runner receipt history.

use diesel::prelude::*;
use diesel::sql_types::{self, Array, BigInt, Bytea, Text};
use mkc_db::schema::agent_runner::agent_runner_receipts;
use mkc_db::schema::agent_runner_projection::{agent_runner_child_threads, agent_runner_cursors};
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_store_interface::agent_receipt_projection::{
    AgentReceiptProjection, CursorClaim, ProjectionTurn, ReceiptCursor, ReceiptRunner,
    RunnerChildThread, RunnerReceipt, RunnerReceiptJson,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_runner_commands;
use crate::queries::PgQueries;

use super::projection_writes;

#[derive(QueryableByName)]
struct RunnerRow {
    #[diesel(sql_type = Bytea)]
    runner_id: Vec<u8>,
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
}

impl From<RunnerRow> for ReceiptRunner {
    fn from(row: RunnerRow) -> Self {
        Self {
            id: row.runner_id,
            sandbox_id: row.sandbox_id,
        }
    }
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
    fn runners_with_pending_receipts(&mut self) -> Result<Vec<ReceiptRunner>> {
        Ok(diesel::sql_query(
            "SELECT s.runner_id, s.sandbox_id FROM agent_runner_states s
             LEFT JOIN agent_runner_cursors c ON c.runner_id = s.runner_id
             WHERE EXISTS (
                 SELECT 1 FROM agent_runner_receipts r
                 WHERE r.runner_id = s.runner_id AND r.id > COALESCE(c.receipt_id, 0)
             )
             ORDER BY s.runner_id",
        )
        .load::<RunnerRow>(self.connection)
        .context("find runners with pending receipts")?
        .into_iter()
        .map(Into::into)
        .collect())
    }

    fn lock_sandbox_receipt_runners(&mut self, sandboxes: &[Uuid]) -> Result<Vec<ReceiptRunner>> {
        diesel::sql_query(
            "SELECT id FROM agent_branch_sandboxes
             WHERE id = ANY($1) ORDER BY id FOR NO KEY UPDATE",
        )
        .bind::<Array<sql_types::Uuid>, _>(sandboxes)
        .execute(self.connection)
        .context("lock the sandbox records of the receipt runners")?;
        Ok(diesel::sql_query(
            "SELECT runner_id, sandbox_id FROM agent_runner_states
             WHERE sandbox_id = ANY($1) ORDER BY runner_id FOR NO KEY UPDATE",
        )
        .bind::<Array<sql_types::Uuid>, _>(sandboxes)
        .load::<RunnerRow>(self.connection)
        .context("lock the sandbox records' runner states")?
        .into_iter()
        .map(Into::into)
        .collect())
    }

    fn claim_runner_receipt_cursor(
        &mut self,
        runner: &[u8],
        claim: CursorClaim,
    ) -> Result<Option<ReceiptCursor>> {
        let sandbox = diesel::sql_query(
            "SELECT s.id AS sandbox_id, s.agent_branch_id AS branch_id, s.project_id
             FROM agent_runner_states r
             JOIN agent_branch_sandboxes s ON s.id = r.sandbox_id
             WHERE r.runner_id = $1 FOR NO KEY UPDATE OF s",
        )
        .sql(match claim {
            CursorClaim::SkipLocked => " SKIP LOCKED",
            CursorClaim::Wait => "",
        })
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
        let cursor = agent_runner_cursors::table
            .find(runner)
            .select(agent_runner_cursors::receipt_id)
            .for_update();
        let receipt = match claim {
            CursorClaim::SkipLocked => cursor.skip_locked().first::<i64>(self.connection),
            CursorClaim::Wait => cursor.first::<i64>(self.connection),
        }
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
        sandboxes: &[Uuid],
        turns: &[Uuid],
    ) -> Result<Vec<ProjectionTurn>> {
        projection_writes::lock_turns(self.connection, sandboxes, turns)
    }

    fn lock_sandbox_runner_commands(&mut self, sandboxes: &[Uuid]) -> Result<()> {
        agent_runner_commands::lock_sandboxes(self.connection, sandboxes)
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
}

fn read_children(connection: &mut PgConnection, runner: &[u8]) -> Result<Vec<RunnerChildThread>> {
    agent_runner_child_threads::table
        .filter(agent_runner_child_threads::runner_id.eq(runner))
        .select((
            agent_runner_child_threads::stream_id,
            agent_runner_child_threads::thread_id,
            agent_runner_child_threads::parent_thread,
            agent_runner_child_threads::session_id,
            agent_runner_child_threads::session_turn_id,
        ))
        .load::<(Vec<u8>, Vec<u8>, Vec<u8>, Uuid, Uuid)>(connection)
        .context("read the runner's child threads")?
        .into_iter()
        .map(
            |(stream_id, thread_id, parent_thread, session_id, session_turn_id)| {
                Ok(RunnerChildThread {
                    stream_id: String::from_utf8(stream_id).context("decode child stream ID")?,
                    thread_id: String::from_utf8(thread_id).context("decode child thread ID")?,
                    parent_thread: String::from_utf8(parent_thread)
                        .context("decode parent thread ID")?,
                    session_id,
                    session_turn_id,
                })
            },
        )
        .collect()
}
