//! The stored daily counts of the operator history, one row for each UTC day.
//!
//! The day is the primary key, so the newest-first read walks its index backwards, and a
//! second store of the same day replaces every count of that row.

use chrono::{DateTime, NaiveDate, Utc};
use diesel::prelude::*;
use mkc_db::schema::operator::operator_daily_counts;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator_counts::{DailyCounts, PlanCounts};
use mkc_store_interface::organization::SeatCounts;

use crate::queries::PgQueries;

#[derive(Queryable, Selectable, Insertable, AsChangeset)]
#[diesel(table_name = operator_daily_counts)]
#[diesel(primary_key(day))]
struct Row {
    day: NaiveDate,
    users: i64,
    sign_ups: i64,
    builds: i64,
    active_30_days: i64,
    active_90_days: i64,
    free_workspaces: i64,
    team_workspaces: i64,
    projects: i64,
    publications: i64,
    stored_bytes: i64,
    subscriptions: i64,
    editor_seats: i64,
    collaborator_seats: i64,
    counted_at: DateTime<Utc>,
}

impl Row {
    fn dto(self) -> DailyCounts {
        DailyCounts {
            day: self.day,
            users: self.users,
            sign_ups: self.sign_ups,
            builds: self.builds,
            active_30_days: self.active_30_days,
            active_90_days: self.active_90_days,
            workspaces: PlanCounts {
                free: self.free_workspaces,
                team: self.team_workspaces,
            },
            projects: self.projects,
            publications: self.publications,
            stored_bytes: self.stored_bytes,
            subscriptions: self.subscriptions,
            seats: SeatCounts {
                editors: self.editor_seats,
                collaborators: self.collaborator_seats,
            },
            counted_at: self.counted_at,
        }
    }

    fn record(value: &DailyCounts) -> Self {
        Self {
            day: value.day,
            users: value.users,
            sign_ups: value.sign_ups,
            builds: value.builds,
            active_30_days: value.active_30_days,
            active_90_days: value.active_90_days,
            free_workspaces: value.workspaces.free,
            team_workspaces: value.workspaces.team,
            projects: value.projects,
            publications: value.publications,
            stored_bytes: value.stored_bytes,
            subscriptions: value.subscriptions,
            editor_seats: value.seats.editors,
            collaborator_seats: value.seats.collaborators,
            counted_at: value.counted_at,
        }
    }
}

impl PgQueries<'_> {
    /// At most `limit` stored days, newest first.
    pub(super) fn daily_counts(&mut self, limit: i64) -> Result<Vec<DailyCounts>> {
        let rows = operator_daily_counts::table
            .order(operator_daily_counts::day.desc())
            .limit(limit.max(0))
            .select(Row::as_select())
            .load(self.connection)
            .context("read operator daily counts")?;
        Ok(rows.into_iter().map(Row::dto).collect())
    }

    /// Insert the counts of a day, or replace every count of its stored row.
    pub(super) fn save_daily_counts(&mut self, counts: &DailyCounts) -> Result<()> {
        let row = Row::record(counts);
        diesel::insert_into(operator_daily_counts::table)
            .values(&row)
            .on_conflict(operator_daily_counts::day)
            .do_update()
            .set(&row)
            .execute(self.connection)
            .context("store operator daily counts")?;
        Ok(())
    }
}
