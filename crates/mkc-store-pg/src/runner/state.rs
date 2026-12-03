//! Read runner checkpoints and write them with their numbered receipts.

use diesel::prelude::*;
use diesel::sql_types::{BigInt, Bytea, Text};
use mkc_store_interface::error::{ErrorResultExt, Result};
use runner_receiver::{RunnerState, StoredReceipt};

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = Text)]
    checkpoint: String,
}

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

pub(super) fn read(connection: &mut PgConnection, runner: &[u8]) -> Result<RunnerState> {
    diesel::sql_query(
        "SELECT state::text AS checkpoint FROM agent_runner_states WHERE runner_id = $1",
    )
    .bind::<Bytea, _>(runner)
    .get_result::<Row>(connection)
    .optional()
    .context("read runner state")?
    .map_or_else(|| Ok(RunnerState::default()), |row| decode(&row.checkpoint))
}

pub(super) fn lock(connection: &mut PgConnection, runner: &[u8]) -> Result<String> {
    let empty = encode(&RunnerState::default())?;
    diesel::sql_query(
        "INSERT INTO agent_runner_states (runner_id, state) VALUES ($1, $2::json)
         ON CONFLICT (runner_id) DO NOTHING",
    )
    .bind::<Bytea, _>(runner)
    .bind::<Text, _>(empty)
    .execute(connection)
    .context("reserve runner state row")?;
    Ok(diesel::sql_query(
        "SELECT state::text AS checkpoint FROM agent_runner_states WHERE runner_id = $1 FOR UPDATE",
    )
    .bind::<Bytea, _>(runner)
    .get_result::<Row>(connection)
    .context("lock runner state row")?
    .checkpoint)
}

pub(super) fn encode(state: &RunnerState) -> Result<String> {
    serde_json::to_string(state).context("encode runner state")
}

pub(super) fn decode(checkpoint: &str) -> Result<RunnerState> {
    serde_json::from_str(checkpoint).context("decode runner state")
}

pub(super) fn write(
    connection: &mut PgConnection,
    runner: &[u8],
    checkpoint: &str,
    receipt: Option<&Receipt>,
) -> Result<()> {
    diesel::sql_query("UPDATE agent_runner_states SET state = $2::json WHERE runner_id = $1")
        .bind::<Bytea, _>(runner)
        .bind::<Text, _>(checkpoint)
        .execute(connection)
        .context("update runner state")?;
    if let Some(receipt) = receipt {
        diesel::sql_query(
            "INSERT INTO agent_runner_receipts (runner_id, stream_id, event_number, receipt)
             VALUES ($1, $2, $3, $4::json)",
        )
        .bind::<Bytea, _>(runner)
        .bind::<Bytea, _>(&receipt.stream_id)
        .bind::<BigInt, _>(receipt.number)
        .bind::<Text, _>(&receipt.json)
        .execute(connection)
        .context("insert runner receipt")?;
    }
    Ok(())
}
