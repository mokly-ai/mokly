//! Receipt projector queries for turn, command and message rows.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Array, Bool};
use mkc_db::schema::agent_runner_projection::agent_runner_child_threads;
use mkc_db::schema::agent_sessions::agent_session_messages;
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
    sandbox: Uuid,
    turns: &[Uuid],
) -> Result<Vec<ProjectionTurn>> {
    Ok(diesel::sql_query(
        "SELECT id, session_id, ended_at IS NOT NULL AS ended FROM agent_turns
         WHERE sandbox_id = $1 AND id = ANY($2) ORDER BY id FOR UPDATE",
    )
    .bind::<sql_types::Uuid, _>(sandbox)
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
            agent_runner_child_threads::stream_id.eq(&child.stream_id),
            agent_runner_child_threads::thread_id.eq(&child.thread_id),
            agent_runner_child_threads::parent_thread.eq(&child.parent_thread),
            agent_runner_child_threads::session_id.eq(child.session_id),
            agent_runner_child_threads::session_turn_id.eq(child.session_turn_id),
        ))
        .on_conflict_do_nothing()
        .execute(connection)
        .context("store the runner's child thread")?;
    Ok(())
}

pub(super) fn release_unused(
    connection: &mut PgConnection,
    session: Uuid,
    turn: Uuid,
    consumed: &[Uuid],
    dropped_at: Option<DateTime<Utc>>,
) -> Result<usize> {
    diesel::update(
        agent_session_messages::table
            .filter(agent_session_messages::session_id.eq(session))
            .filter(agent_session_messages::turn_id.eq(turn))
            .filter(agent_session_messages::id.ne_all(consumed))
            .filter(agent_session_messages::dropped_at.is_null()),
    )
    .set((
        agent_session_messages::turn_id.eq(None::<Uuid>),
        agent_session_messages::dropped_at.eq(dropped_at),
    ))
    .execute(connection)
    .context("release unused messages of the ended turn")
}

pub(super) fn wait_again(
    connection: &mut PgConnection,
    session: Uuid,
    message: Uuid,
    turn: Uuid,
) -> Result<bool> {
    let changed = diesel::sql_query(
        "UPDATE agent_session_messages SET turn_id = NULL
         WHERE session_id = $1 AND id = $2 AND turn_id = $3 AND dropped_at IS NULL
         AND NOT EXISTS (
             SELECT 1 FROM agent_turns t
             JOIN agent_branch_sandboxes s ON s.id = t.sandbox_id
             WHERE t.id = $3 AND t.session_id = $1 AND t.ended_at IS NOT NULL
             AND (t.stop_cause IS NOT NULL OR s.state = 'ended')
         )",
    )
    .bind::<sql_types::Uuid, _>(session)
    .bind::<sql_types::Uuid, _>(message)
    .bind::<sql_types::Uuid, _>(turn)
    .execute(connection)
    .context("return a refused steering message to the waiting set")?;
    Ok(changed == 1)
}
