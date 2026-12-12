//! The session tabs that each reader hid.

use std::collections::HashSet;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_hidden_tabs::agent_hidden_tabs;
use mkc_domain::ids::UserId;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

pub(super) fn hide(
    queries: &mut PgQueries<'_>,
    reader: UserId,
    session: Uuid,
    at: DateTime<Utc>,
) -> Result<()> {
    diesel::insert_into(agent_hidden_tabs::table)
        .values((
            agent_hidden_tabs::user_id.eq(reader.0),
            agent_hidden_tabs::session_id.eq(session),
            agent_hidden_tabs::hidden_at.eq(at),
        ))
        .on_conflict((agent_hidden_tabs::user_id, agent_hidden_tabs::session_id))
        .do_nothing()
        .execute(queries.connection)
        .context("hide agent session tab")?;
    Ok(())
}

pub(super) fn show(queries: &mut PgQueries<'_>, reader: UserId, session: Uuid) -> Result<()> {
    diesel::delete(agent_hidden_tabs::table.find((reader.0, session)))
        .execute(queries.connection)
        .context("show agent session tab")?;
    Ok(())
}

pub(super) fn hidden(
    queries: &mut PgQueries<'_>,
    reader: UserId,
    sessions: &[Uuid],
) -> Result<HashSet<Uuid>> {
    Ok(agent_hidden_tabs::table
        .filter(agent_hidden_tabs::user_id.eq(reader.0))
        .filter(agent_hidden_tabs::session_id.eq_any(sessions))
        .select(agent_hidden_tabs::session_id)
        .load::<Uuid>(queries.connection)
        .context("read hidden agent session tabs")?
        .into_iter()
        .collect())
}
