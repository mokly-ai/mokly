//! The counts of the operator overview and of each stored day, one statement each.
//!
//! The totals read every row of their tables, because no B-tree index serves a count of
//! the whole table. The tables are small, and only the overview and the daily command
//! read them. The build results read through the `builds_retention` index of the finish
//! times. The plan and state spellings are the stable values of the database checks.

use chrono::{DateTime, NaiveDate, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Timestamptz};
use mkc_db::schema::authentication::users;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator_counts::{
    BuildResults, DailyCounts, OperatorCounts, OperatorTotals, PlanCounts,
};
use mkc_store_interface::organization::SeatCounts;

use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct TotalsRow {
    #[diesel(sql_type = BigInt)]
    users: i64,
    #[diesel(sql_type = BigInt)]
    free_workspaces: i64,
    #[diesel(sql_type = BigInt)]
    team_workspaces: i64,
    #[diesel(sql_type = BigInt)]
    projects: i64,
    #[diesel(sql_type = BigInt)]
    publications: i64,
    #[diesel(sql_type = BigInt)]
    stored_bytes: i64,
    #[diesel(sql_type = BigInt)]
    subscriptions: i64,
    #[diesel(sql_type = BigInt)]
    editor_seats: i64,
    #[diesel(sql_type = BigInt)]
    collaborator_seats: i64,
}

#[derive(QueryableByName)]
struct BuildResultsRow {
    #[diesel(sql_type = BigInt)]
    published: i64,
    #[diesel(sql_type = BigInt)]
    failed: i64,
    #[diesel(sql_type = BigInt)]
    timed_out: i64,
    #[diesel(sql_type = BigInt)]
    cancelled: i64,
    #[diesel(sql_type = BigInt)]
    superseded: i64,
}

impl OperatorCounts for PgQueries<'_> {
    fn operator_totals(&mut self, until: DateTime<Utc>) -> Result<OperatorTotals> {
        let row: TotalsRow = diesel::sql_query(include_str!("totals.sql"))
            .bind::<Timestamptz, _>(until)
            .get_result(self.connection)
            .context("count operator totals")?;
        Ok(OperatorTotals {
            users: row.users,
            workspaces: PlanCounts {
                free: row.free_workspaces,
                team: row.team_workspaces,
            },
            projects: row.projects,
            publications: row.publications,
            stored_bytes: row.stored_bytes,
            subscriptions: row.subscriptions,
            seats: SeatCounts {
                editors: row.editor_seats,
                collaborators: row.collaborator_seats,
            },
        })
    }

    fn operator_sign_ups(&mut self, from: DateTime<Utc>, until: DateTime<Utc>) -> Result<i64> {
        users::table
            .filter(users::created_at.ge(from))
            .filter(users::created_at.lt(until))
            .count()
            .get_result(self.connection)
            .context("count operator sign-ups")
    }

    fn operator_active_accounts(&mut self, since: NaiveDate) -> Result<i64> {
        users::table
            .filter(users::last_active_on.ge(since))
            .count()
            .get_result(self.connection)
            .context("count operator active accounts")
    }

    fn operator_build_results(
        &mut self,
        from: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<BuildResults> {
        let row: BuildResultsRow = diesel::sql_query(include_str!("build_results.sql"))
            .bind::<Timestamptz, _>(from)
            .bind::<Timestamptz, _>(until)
            .get_result(self.connection)
            .context("count operator build results")?;
        Ok(BuildResults {
            published: row.published,
            failed: row.failed,
            timed_out: row.timed_out,
            cancelled: row.cancelled,
            superseded: row.superseded,
        })
    }

    fn operator_daily_counts(&mut self, limit: i64) -> Result<Vec<DailyCounts>> {
        self.daily_counts(limit)
    }

    fn save_operator_daily_counts(&mut self, counts: &DailyCounts) -> Result<()> {
        self.save_daily_counts(counts)
    }
}
