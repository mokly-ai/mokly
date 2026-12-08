//! The title job's claim, its read of the first message, and the write that fills an empty title.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::{
    agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

/// Hold the oldest session with no title whose claim is absent or ended. A session that
/// another transaction locked is skipped, not awaited.
pub(super) fn claim(
    queries: &mut PgQueries<'_>,
    now: DateTime<Utc>,
    until: DateTime<Utc>,
) -> Result<Option<Uuid>> {
    let Some(id) = agent_sessions::table
        .filter(agent_sessions::title.is_null())
        .filter(
            agent_sessions::title_claimed_until
                .is_null()
                .or(agent_sessions::title_claimed_until.le(now)),
        )
        .order((agent_sessions::created_at.asc(), agent_sessions::id.asc()))
        .select(agent_sessions::id)
        .for_update()
        .skip_locked()
        .first::<Uuid>(queries.connection)
        .optional()
        .context("lock the oldest session that waits for a title")?
    else {
        return Ok(None);
    };
    diesel::update(agent_sessions::table.find(id))
        .set(agent_sessions::title_claimed_until.eq(until))
        .execute(queries.connection)
        .context("claim a session for its title")?;
    Ok(Some(id))
}

pub(super) fn first_message(queries: &mut PgQueries<'_>, id: Uuid) -> Result<Option<String>> {
    agent_session_events::table
        .inner_join(
            agent_session_messages::table.on(agent_session_messages::session_id
                .eq(agent_session_events::session_id)
                .and(agent_session_events::message_id.eq(agent_session_messages::id.nullable()))),
        )
        .filter(agent_session_events::session_id.eq(id))
        .filter(agent_session_events::sequence.eq(1))
        .select(agent_session_messages::body)
        .first::<Vec<u8>>(queries.connection)
        .optional()
        .context("read the first message of a session")?
        .map(|body| String::from_utf8(body).context("decode the first message of a session"))
        .transpose()
}

/// Fill the title of a session that has none, and end its claim.
pub(super) fn set(queries: &mut PgQueries<'_>, id: Uuid, title: &str) -> Result<bool> {
    let changed = diesel::update(
        agent_sessions::table
            .find(id)
            .filter(agent_sessions::title.is_null()),
    )
    .set((
        agent_sessions::title.eq(title),
        agent_sessions::title_claimed_until.eq(None::<DateTime<Utc>>),
    ))
    .execute(queries.connection)
    .context("set the title of a session")?;
    Ok(changed == 1)
}
