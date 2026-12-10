//! Read a sandbox record's runner checkpoints and write them with their numbered receipts.
//!
//! Each statement filters the state rows on the bound record, so another record's row is never
//! read, locked or changed. The primary key of `agent_runner_states` serves each statement, and
//! the record filter applies to the one row of the runner ID.

use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Nullable, Text};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use runner_receiver::{RunnerState, StoredReceipt};
use uuid::Uuid;

use crate::agent_runner_commands;

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = Text)]
    checkpoint: String,
}

/// The runner ID has no state row of the bound sandbox record after the reserve: its row belongs
/// to another record, or a concurrent delete of its record removed it.
#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/runner] the runner has no state row of the bound sandbox")]
struct NotBound;

pub(super) struct Receipt {
    stream_id: Vec<u8>,
    number: i64,
    json: String,
}

impl Receipt {
    pub(super) fn encode(receipt: &StoredReceipt) -> Result<Self> {
        Ok(Self {
            stream_id: receipt.stream_id.as_str().as_bytes().to_vec(),
            number: i64::try_from(receipt.event_number.get())
                .context("encode runner event number")?,
            json: serde_json::to_string(receipt).context("encode runner receipt")?,
        })
    }
}

/// The changes of one write: the new checkpoint, a new receipt, and the turn whose first end the
/// receipt records.
pub(super) struct Write {
    pub(super) checkpoint: String,
    pub(super) receipt: Option<Receipt>,
    pub(super) ended_turn: Option<String>,
}

/// Read the checkpoint of a runner of the record, or the empty state when the record has none.
pub(super) fn read(
    connection: &mut PgConnection,
    sandbox: Uuid,
    runner: &[u8],
) -> Result<RunnerState> {
    diesel::sql_query(
        "SELECT state::text AS checkpoint FROM agent_runner_states
         WHERE runner_id = $1 AND sandbox_id = $2",
    )
    .bind::<Bytea, _>(runner)
    .bind::<sql_types::Uuid, _>(sandbox)
    .get_result::<Row>(connection)
    .optional()
    .context("read runner state")?
    .map_or_else(|| Ok(RunnerState::default()), |row| decode(&row.checkpoint))
}

/// Reserve the runner's row for the record when it has none, then lock and read it. Fail when the
/// runner ID's row belongs to another record.
pub(super) fn lock(connection: &mut PgConnection, sandbox: Uuid, runner: &[u8]) -> Result<String> {
    if let Some(row) = lock_checkpoint(connection, sandbox, runner)? {
        return Ok(row.checkpoint);
    }
    fence_new_runner(connection, sandbox)?;
    let empty = encode(&RunnerState::default())?;
    diesel::sql_query(
        "INSERT INTO agent_runner_states (runner_id, sandbox_id, state) VALUES ($1, $2, $3::json)
         ON CONFLICT (runner_id) DO NOTHING",
    )
    .bind::<Bytea, _>(runner)
    .bind::<sql_types::Uuid, _>(sandbox)
    .bind::<Text, _>(empty)
    .execute(connection)
    .context("reserve runner state row")?;
    match lock_checkpoint(connection, sandbox, runner)? {
        Some(row) => Ok(row.checkpoint),
        None => Err(Error::internal(NotBound)),
    }
}

/// Make a finalizer with a snapshot from before the first checkpoint retry when
/// it takes the sandbox lock. The record's state and the notices stay the same.
fn fence_new_runner(connection: &mut PgConnection, sandbox: Uuid) -> Result<()> {
    diesel::sql_query("UPDATE agent_branch_sandboxes SET state = state WHERE id = $1")
        .bind::<sql_types::Uuid, _>(sandbox)
        .execute(connection)
        .context("fence the first runner checkpoint with its sandbox")?;
    Ok(())
}

fn lock_checkpoint(
    connection: &mut PgConnection,
    sandbox: Uuid,
    runner: &[u8],
) -> Result<Option<Row>> {
    diesel::sql_query(
        "SELECT state::text AS checkpoint FROM agent_runner_states
         WHERE runner_id = $1 AND sandbox_id = $2 FOR NO KEY UPDATE",
    )
    .bind::<Bytea, _>(runner)
    .bind::<sql_types::Uuid, _>(sandbox)
    .get_result::<Row>(connection)
    .optional()
    .context("lock runner state row")
}

pub(super) fn encode(state: &RunnerState) -> Result<String> {
    serde_json::to_string(state).context("encode runner state")
}

pub(super) fn decode(checkpoint: &str) -> Result<RunnerState> {
    serde_json::from_str(checkpoint).context("decode runner state")
}

/// Write the locked row of the runner, its new receipt, and the delete of the waiting commands of
/// the turn that the receipt ends.
pub(super) fn write(
    connection: &mut PgConnection,
    sandbox: Uuid,
    runner: &[u8],
    write: &Write,
) -> Result<()> {
    diesel::sql_query(
        "UPDATE agent_runner_states SET state = $3::json WHERE runner_id = $1 AND sandbox_id = $2",
    )
    .bind::<Bytea, _>(runner)
    .bind::<sql_types::Uuid, _>(sandbox)
    .bind::<Text, _>(&write.checkpoint)
    .execute(connection)
    .context("update runner state")?;
    if let Some(receipt) = &write.receipt {
        let ended_turn = write.ended_turn.as_deref().and_then(canonical_turn_id);
        diesel::sql_query(
            "INSERT INTO agent_runner_receipts (runner_id, stream_id, event_number, receipt, ended_turn_id)
             VALUES ($1, $2, $3, $4::json, $5)",
        )
        .bind::<Bytea, _>(runner)
        .bind::<Bytea, _>(&receipt.stream_id)
        .bind::<BigInt, _>(receipt.number)
        .bind::<Text, _>(&receipt.json)
        .bind::<Nullable<sql_types::Uuid>, _>(ended_turn)
        .execute(connection)
        .context("insert runner receipt")?;
    }
    if let Some(turn) = &write.ended_turn {
        agent_runner_commands::delete_turn(connection, sandbox, turn)?;
    }
    Ok(())
}

/// Only the canonical UUID spelling can identify a Mokly turn row.
fn canonical_turn_id(id: &str) -> Option<Uuid> {
    Uuid::parse_str(id)
        .ok()
        .filter(|uuid| uuid.to_string() == id)
}
