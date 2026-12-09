//! Newest-first keyset pages of every account and every workspace.
//!
//! A search is a case-insensitive substring: the statements compare with `ILIKE` and a
//! pattern whose `\`, `%` and `_` are escaped. No B-tree index serves a substring, so a
//! page reads the whole table and sorts it by the creation key. The tables are small;
//! a trigram index can serve the same predicates when they grow. Postgres text holds no
//! NUL character, so a search that holds one matches no row and runs no statement.

use chrono::{DateTime, NaiveDate, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Date, Nullable, Text, Timestamptz};
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator::{CreationKey, OperatorUser, OperatorWorkspace};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::summary;

#[derive(QueryableByName)]
struct UserRow {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = Text)]
    email: String,
    #[diesel(sql_type = Nullable<Text>)]
    github_login: Option<String>,
    #[diesel(sql_type = BigInt)]
    workspaces: i64,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
    #[diesel(sql_type = Nullable<Date>)]
    last_active_on: Option<NaiveDate>,
}

#[derive(QueryableByName)]
struct WorkspaceRow {
    #[diesel(embed)]
    workspace: summary::Row,
    #[diesel(sql_type = BigInt)]
    members: i64,
    #[diesel(sql_type = BigInt)]
    projects: i64,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
}

impl PgQueries<'_> {
    /// One page of accounts after the key, with their GitHub login, workspace count and
    /// last-active date.
    pub(super) fn user_page(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorUser>> {
        if search.is_some_and(holds_nul) {
            return Ok(Vec::new());
        }
        let rows: Vec<UserRow> = diesel::sql_query(include_str!("users.sql"))
            .bind::<Nullable<Text>, _>(search.map(contains))
            .bind::<Nullable<Timestamptz>, _>(after.map(|key| key.created_at))
            .bind::<Nullable<diesel::sql_types::Uuid>, _>(after.map(|key| key.id))
            .bind::<BigInt, _>(limit.clamp(1, 101))
            .load(self.connection)
            .context("read operator user page")?;
        Ok(rows
            .into_iter()
            .map(|row| OperatorUser {
                id: row.id.into(),
                email: row.email,
                github_login: row.github_login,
                workspaces: row.workspaces,
                created_at: row.created_at,
                last_active_on: row.last_active_on,
            })
            .collect())
    }

    /// One page of workspaces after the key, with their member and project counts.
    pub(super) fn workspace_page(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorWorkspace>> {
        if search.is_some_and(holds_nul) {
            return Ok(Vec::new());
        }
        let rows: Vec<WorkspaceRow> = diesel::sql_query(include_str!("workspaces.sql"))
            .bind::<Nullable<Text>, _>(search.map(contains))
            .bind::<Nullable<Timestamptz>, _>(after.map(|key| key.created_at))
            .bind::<Nullable<diesel::sql_types::Uuid>, _>(after.map(|key| key.id))
            .bind::<BigInt, _>(limit.clamp(1, 101))
            .load(self.connection)
            .context("read operator workspace page")?;
        rows.into_iter()
            .map(|row| {
                Ok(OperatorWorkspace {
                    workspace: row.workspace.dto()?,
                    members: row.members,
                    projects: row.projects,
                    created_at: row.created_at,
                })
            })
            .collect()
    }
}

/// Whether a search holds a character that no Postgres text value holds.
fn holds_nul(search: &str) -> bool {
    search.contains('\0')
}

/// The `ILIKE` pattern of every value that contains `search`, with `\`, `%` and `_`
/// matched literally.
fn contains(search: &str) -> String {
    let mut pattern = String::with_capacity(search.len() + 2);
    pattern.push('%');
    for character in search.chars() {
        if matches!(character, '\\' | '%' | '_') {
            pattern.push('\\');
        }
        pattern.push(character);
    }
    pattern.push('%');
    pattern
}
