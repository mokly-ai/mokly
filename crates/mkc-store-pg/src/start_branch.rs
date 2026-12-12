//! The start branches of a project's linked repository in one statement.
//!
//! The default branch comes first, even without an observed head. A search
//! keeps names that contain its text, ignoring case, with no pattern
//! characters. The exact non-default name follows a matching default branch.
//! The other observed branches with a head follow, newest commit first,
//! with missing commit dates last and ties ordered by name. The keyset
//! derives the exact rank from the search. The keyset and `ORDER BY` both
//! compare names bytewise (`COLLATE "C"`).

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Bool, Nullable, Text, Timestamptz};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::start_branch::{StartBranch, StartBranches};

use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = Bool)]
    is_default: bool,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    committed_at: Option<DateTime<Utc>>,
    #[diesel(sql_type = Text)]
    name: String,
}

impl StartBranches for PgQueries<'_> {
    fn start_branches(
        &mut self,
        project: ProjectId,
        search: Option<&str>,
        after: Option<&StartBranch>,
        limit: i64,
    ) -> Result<Vec<StartBranch>> {
        let rows: Vec<Row> = diesel::sql_query(include_str!("start_branch.sql"))
            .bind::<diesel::sql_types::Uuid, _>(project.0)
            .bind::<Nullable<Text>, _>(search)
            .bind::<Nullable<Bool>, _>(after.map(|key| key.is_default))
            .bind::<Nullable<Timestamptz>, _>(after.and_then(|key| key.committed_at))
            .bind::<Nullable<Text>, _>(after.map(|key| &key.name))
            .bind::<BigInt, _>(limit.clamp(1, 101))
            .load(self.connection)
            .context("read start branches")?;
        Ok(rows
            .into_iter()
            .map(|row| StartBranch {
                is_default: row.is_default,
                committed_at: row.committed_at,
                name: row.name,
            })
            .collect())
    }
}
