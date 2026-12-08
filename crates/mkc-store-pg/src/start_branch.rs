//! The start branches of a project's linked repository in one statement.
//!
//! The default branch comes first, whether or not the API observed it. The
//! other observed branches that GitHub did not delete follow, newest head
//! commit first, then the branches with no commit date, then by name. Names
//! compare bytewise (`COLLATE "C"`), so the keyset predicate and the
//! `ORDER BY` agree under any collation. A search keeps the names that
//! contain it after both sides are lowercased, with no pattern characters.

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
