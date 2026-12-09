//! Bounded cleanup of expired connect codes, finished links and stale replicas.

use std::sync::Arc;
use std::time::Duration;

use chrono::TimeDelta;
use mkc_auth::runtime::Runtime;
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::store::{Callback, Store};

use crate::error::{ApiError, ApiErrorResultExt, Result};

const BATCH_SIZE: u32 = 1_000;
const RUN_BUDGET: Duration = Duration::from_secs(30);
const STATEMENT_BUDGET: Duration = Duration::from_secs(5);
const MIN_STATEMENT_BUDGET: Duration = Duration::from_millis(1);

/// Deleted row counts from committed transactions.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PruneReport {
    /// Expired connect codes removed, including used codes.
    pub codes: usize,
    /// Replaced or ended links removed.
    pub links: usize,
    /// Stale replicas without a link reference removed.
    pub replicas: usize,
}

/// Connect record cleanup for scheduled maintenance.
#[unimock::unimock(api = ConnectPrunerMock)]
pub trait ConnectPruner: Send + Sync {
    /// Commit bounded batches until all kinds are drained or the run budget expires.
    fn prune(&self) -> Result<PruneReport>;
}

/// Store-backed cleanup with one retention cutoff and a monotonic run budget.
pub struct ConnectPrune {
    /// Transactional query boundary.
    pub store: Arc<dyn Store>,
    /// Clock for the retention cutoff and elapsed run time.
    pub runtime: Arc<dyn Runtime>,
    /// Time to keep records past their retention boundary.
    pub retention: Duration,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/maintenance/connect] retention cutoff exceeds clock range")]
struct CutoffOverflow;

impl ConnectPruner for ConnectPrune {
    fn prune(&self) -> Result<PruneReport> {
        let started = self.runtime.monotonic();
        let now = self.runtime.now();
        let retention =
            TimeDelta::from_std(self.retention).context("convert connect retention interval")?;
        let before = now
            .checked_sub_signed(retention)
            .ok_or_else(|| ApiError::internal(CutoffOverflow))?;
        let mut report = PruneReport::default();
        let mut tables = [
            (Records::Codes, false),
            (Records::Links, false),
            (Records::Replicas, false),
        ];
        while tables.iter().any(|(_, exhausted)| !exhausted) {
            for (records, exhausted) in &mut tables {
                if *exhausted {
                    continue;
                }
                if self.remaining(started) < MIN_STATEMENT_BUDGET {
                    return Ok(report);
                }
                let mut deleted = None;
                self.store
                    .transaction(&mut Callback(&mut |queries| {
                        deleted = None;
                        let allowance = self.remaining(started);
                        if allowance < MIN_STATEMENT_BUDGET {
                            return Ok(());
                        }
                        let batch = PruneBatch {
                            limit: BATCH_SIZE,
                            timeout: allowance.min(STATEMENT_BUDGET),
                        };
                        deleted = Some(match records {
                            Records::Codes => queries.prune_connect_codes(before, batch)?,
                            Records::Links => queries.prune_connect_links(before, batch)?,
                            Records::Replicas => queries.prune_connect_replicas(before, batch)?,
                        });
                        Ok(())
                    }))
                    .context("commit connect prune batch")?;
                let Some(deleted) = deleted else {
                    return Ok(report);
                };
                match records {
                    Records::Codes => report.codes += deleted,
                    Records::Links => report.links += deleted,
                    Records::Replicas => report.replicas += deleted,
                }
                *exhausted = deleted < BATCH_SIZE as usize;
            }
        }
        Ok(report)
    }
}

impl ConnectPrune {
    fn remaining(&self, started: Duration) -> Duration {
        RUN_BUDGET.saturating_sub(self.runtime.monotonic().saturating_sub(started))
    }
}

enum Records {
    Codes,
    Links,
    Replicas,
}

#[cfg(test)]
#[path = "_tests_/connect_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/connect_deadline_tests.rs"]
mod deadline_tests;
