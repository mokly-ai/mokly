//! Postgres queries of the runner command queue.
//!
//! The insert trigger `agent_runner_commands_notice` notifies the channel `mkc_runner_command`
//! with the sandbox ID. Postgres delivers the notice after the commit, so a rolled-back insert
//! sends none, and an insert that conflicts with a waiting command fires no trigger. The unique
//! constraint on the sandbox and the command ID serves the conflict and the deletes of a sandbox;
//! the index on the sandbox and the turn ID serves the delete of a turn.

use diesel::prelude::*;
use diesel::sql_types::{self, Array, Text};
use mkc_db::schema::agent_runner_commands::agent_runner_commands;
use mkc_store_interface::agent_runner_commands::{
    AgentRunnerCommands, NewRunnerCommand, QueuedRunnerCommand,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(Queryable, Selectable)]
#[diesel(table_name = agent_runner_commands)]
struct Row {
    id: i64,
    sandbox_id: Uuid,
    command_id: String,
    turn_id: String,
    secret_key_id: String,
    sealed: Vec<u8>,
}

impl From<Row> for QueuedRunnerCommand {
    fn from(row: Row) -> Self {
        Self {
            id: row.id,
            sandbox_id: row.sandbox_id,
            command_id: row.command_id,
            turn_id: row.turn_id,
            secret_key_id: row.secret_key_id,
            sealed: row.sealed,
        }
    }
}

impl AgentRunnerCommands for PgQueries<'_> {
    fn queue_agent_runner_command(&mut self, command: &NewRunnerCommand) -> Result<bool> {
        let inserted = diesel::insert_into(agent_runner_commands::table)
            .values((
                agent_runner_commands::sandbox_id.eq(command.sandbox_id),
                agent_runner_commands::command_id.eq(&command.command_id),
                agent_runner_commands::turn_id.eq(&command.turn_id),
                agent_runner_commands::secret_key_id.eq(&command.secret_key_id),
                agent_runner_commands::sealed.eq(&command.sealed),
                agent_runner_commands::created_at.eq(command.created_at),
            ))
            .on_conflict((
                agent_runner_commands::sandbox_id,
                agent_runner_commands::command_id,
            ))
            .do_nothing()
            .execute(self.connection)
            .context("queue a runner command")?;
        Ok(inserted == 1)
    }

    fn waiting_agent_runner_commands(&mut self, sandbox: Uuid) -> Result<Vec<QueuedRunnerCommand>> {
        Ok(agent_runner_commands::table
            .filter(agent_runner_commands::sandbox_id.eq(sandbox))
            .order(agent_runner_commands::id)
            .select(Row::as_select())
            .load::<Row>(self.connection)
            .context("read the waiting runner commands of a sandbox")?
            .into_iter()
            .map(Into::into)
            .collect())
    }

    fn delete_waiting_agent_runner_command(&mut self, sandbox: Uuid, id: i64) -> Result<()> {
        diesel::delete(
            agent_runner_commands::table
                .filter(agent_runner_commands::sandbox_id.eq(sandbox))
                .filter(agent_runner_commands::id.eq(id)),
        )
        .execute(self.connection)
        .context("delete a refused runner command")?;
        Ok(())
    }
}

/// Delete the waiting commands of one turn of a sandbox, in the transaction that stores the first
/// end of the turn.
pub(crate) fn delete_turn(connection: &mut PgConnection, sandbox: Uuid, turn: &str) -> Result<()> {
    delete_matched(connection, sandbox, &[turn.to_owned()], &[])
}

/// Delete commands of ended turns and refused messages, locking queue rows in ID order.
pub(crate) fn delete_matched(
    connection: &mut PgConnection,
    sandbox: Uuid,
    ended_turns: &[String],
    refused_commands: &[String],
) -> Result<()> {
    diesel::sql_query(
        "DELETE FROM agent_runner_commands WHERE id IN (
             SELECT id FROM agent_runner_commands
             WHERE sandbox_id = $1 AND (turn_id = ANY($2) OR command_id = ANY($3))
             ORDER BY id FOR UPDATE
         )",
    )
    .bind::<sql_types::Uuid, _>(sandbox)
    .bind::<Array<Text>, _>(ended_turns)
    .bind::<Array<Text>, _>(refused_commands)
    .execute(connection)
    .context("delete runner commands settled by receipts")?;
    Ok(())
}

/// Delete the waiting commands of a sandbox, in the transaction that ends its record.
pub(crate) fn delete_sandbox(connection: &mut PgConnection, sandbox: Uuid) -> Result<()> {
    diesel::sql_query(
        "DELETE FROM agent_runner_commands WHERE id IN (
             SELECT id FROM agent_runner_commands WHERE sandbox_id = $1 ORDER BY id FOR UPDATE
         )",
    )
    .bind::<sql_types::Uuid, _>(sandbox)
    .execute(connection)
    .context("delete the runner commands of an ended sandbox")?;
    Ok(())
}

pub(crate) fn lock_sandboxes(connection: &mut PgConnection, sandboxes: &[Uuid]) -> Result<()> {
    agent_runner_commands::table
        .filter(agent_runner_commands::sandbox_id.eq_any(sandboxes))
        .select(agent_runner_commands::id)
        .order(agent_runner_commands::id)
        .for_update()
        .load::<i64>(connection)
        .context("lock the sandbox records' waiting runner commands")?;
    Ok(())
}
