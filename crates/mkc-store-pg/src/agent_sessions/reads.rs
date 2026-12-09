//! Exact and paged session reads with activity from the same statement.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Nullable, Text, Timestamptz};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_sessions::{AgentSession, SessionKey};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use super::row::Row;

pub(super) enum Selection<'a> {
    Id(Uuid),
    Branch {
        name: &'a str,
        after: Option<SessionKey>,
    },
}

pub(super) fn read(
    connection: &mut PgConnection,
    project: ProjectId,
    selection: Selection<'_>,
    at: DateTime<Utc>,
    limit: i64,
) -> Result<Vec<AgentSession>> {
    let (id, name, after) = match selection {
        Selection::Id(id) => (Some(id), None, None),
        Selection::Branch { name, after } => (None, Some(name), after),
    };
    diesel::sql_query(include_str!("read.sql"))
        .bind::<sql_types::Uuid, _>(project.0)
        .bind::<Nullable<sql_types::Uuid>, _>(id)
        .bind::<Nullable<Text>, _>(name)
        .bind::<Nullable<Timestamptz>, _>(after.map(|key| key.created_at))
        .bind::<Nullable<sql_types::Uuid>, _>(after.map(|key| key.id))
        .bind::<Timestamptz, _>(at)
        .bind::<BigInt, _>(limit)
        .load::<Row>(connection)
        .context("read project agent sessions")?
        .into_iter()
        .map(Row::dto)
        .collect()
}
