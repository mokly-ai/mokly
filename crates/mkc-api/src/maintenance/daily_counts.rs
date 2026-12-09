//! The daily counts of the operator history: one stored row for the UTC day that ended.
//!
//! The counts read at READ COMMITTED, so that whole-table counts take no serializable
//! read locks from the writes of the day. One transaction then stores the row.

use std::sync::Arc;

use chrono::{Duration, NaiveTime};
use mkc_auth::runtime::Runtime;
use mkc_store_interface::operator_counts::DailyCounts;
use mkc_store_interface::store::{Callback, Store};

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::operator::overview::active_accounts;

/// Count the UTC day that ended before the run, and store its row.
#[unimock::unimock(api = DailyCounterMock)]
pub trait DailyCounter: Send + Sync {
    /// Count the day and store its row, replacing every count that an earlier run stored
    /// for the same day. Return the stored row.
    fn record(&self) -> Result<DailyCounts>;
}

/// Store-backed daily counts that read the injected clock once.
pub struct DailyCount {
    /// The records to count and the history table.
    pub store: Arc<dyn Store>,
    /// The clock whose UTC date follows the counted day.
    pub runtime: Arc<dyn Runtime>,
}

/// A store read that returned without running the count callback.
#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/maintenance/daily_counts] the count read returned no counts")]
struct MissingCounts;

impl DailyCounter for DailyCount {
    fn record(&self) -> Result<DailyCounts> {
        let now = self.runtime.now();
        let end = now.date_naive().and_time(NaiveTime::MIN).and_utc();
        let start = end - Duration::days(1);
        let mut counted = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                let totals = queries.operator_totals(end)?;
                let active = active_accounts(queries, end)?;
                counted = Some(DailyCounts {
                    day: start.date_naive(),
                    users: totals.users,
                    sign_ups: queries.operator_sign_ups(start, end)?,
                    builds: queries.operator_build_results(start, end)?.total(),
                    active_30_days: active.days_30,
                    active_90_days: active.days_90,
                    workspaces: totals.workspaces,
                    projects: totals.projects,
                    publications: totals.publications,
                    stored_bytes: totals.stored_bytes,
                    subscriptions: totals.subscriptions,
                    seats: totals.seats,
                    counted_at: now,
                });
                Ok(())
            }))
            .context("count the operator day")?;
        let counts = counted.ok_or_else(|| ApiError::internal(MissingCounts))?;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                queries.save_operator_daily_counts(&counts)
            }))
            .context("store the operator day")?;
        Ok(counts)
    }
}

#[cfg(test)]
#[path = "_tests_/daily_counts_tests.rs"]
mod tests;
