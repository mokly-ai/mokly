//! Receipt projector queries for turn, command and message rows.

use diesel::prelude::*;
use diesel::sql_types::{self, Array, Bool};
use mkc_db::schema::agent_runner_projection::agent_runner_child_threads;
use mkc_store_interface::agent_receipt_projection::{ProjectionTurn, RunnerChildThread};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

#[derive(QueryableByName)]
struct TurnRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    session_id: Uuid,
    #[diesel(sql_type = Bool)]
    ended: bool,
}

pub(super) fn lock_turns(
    connection: &mut PgConnection,
    sandboxes: &[Uuid],
    turns: &[Uuid],
) -> Result<Vec<ProjectionTurn>> {
    Ok(diesel::sql_query(
        "SELECT id, session_id, ended_at IS NOT NULL AS ended FROM agent_turns
         WHERE sandbox_id = ANY($1) AND id = ANY($2) ORDER BY id FOR UPDATE",
    )
    .bind::<Array<sql_types::Uuid>, _>(sandboxes)
    .bind::<Array<sql_types::Uuid>, _>(turns)
    .load::<TurnRow>(connection)
    .context("lock the receipt batch's turn rows")?
    .into_iter()
    .map(|row| ProjectionTurn {
        id: row.id,
        session_id: row.session_id,
        ended: row.ended,
    })
    .collect())
}

pub(super) fn insert_child(
    connection: &mut PgConnection,
    runner: &[u8],
    child: &RunnerChildThread,
) -> Result<()> {
    diesel::insert_into(agent_runner_child_threads::table)
        .values((
            agent_runner_child_threads::runner_id.eq(runner),
            agent_runner_child_threads::stream_id.eq(child.stream_id.as_bytes()),
            agent_runner_child_threads::thread_id.eq(child.thread_id.as_bytes()),
            agent_runner_child_threads::parent_thread.eq(child.parent_thread.as_bytes()),
            agent_runner_child_threads::session_id.eq(child.session_id),
            agent_runner_child_threads::session_turn_id.eq(child.session_turn_id),
        ))
        .on_conflict_do_nothing()
        .execute(connection)
        .context("store the runner's child thread")?;
    Ok(())
}
