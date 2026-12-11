//! Clock-driven authentication cleanup without mail or credential generation.

use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::store::{Callback, Store};

use crate::error::{Error, ErrorResultExt, Result};
use crate::runtime::Runtime;
use crate::session_policy::IDLE_LIFETIME;

const BATCH_SIZE: u32 = 1_000;

/// Leave two minutes for build pruning and shutdown before the job deadline.
const RUN_BUDGET: Duration = Duration::from_secs(480);
const STATEMENT_BUDGET: Duration = Duration::from_secs(5);
const MIN_STATEMENT_BUDGET: Duration = Duration::from_millis(1);

/// Additional diagnostic retention after the authentication expiry boundary.
pub struct Retention {
    /// Retention of expired links, desktop grants, OAuth codes and logins.
    pub links: Duration,
    /// Absolute or idle-expired session diagnostic lifetime.
    pub sessions: Duration,
    /// Already-reset admission counter lifetime.
    pub rate_limits: Duration,
}

/// Committed deleted row counts; contains no credential or account data.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PruneReport {
    /// Expired links removed.
    pub links: usize,
    /// Expired desktop grants removed, including used grants.
    pub desktop_grants: usize,
    /// Expired authorization codes removed, including used codes.
    pub oauth_codes: usize,
    /// Ended or revoked logins removed.
    pub oauth_logins: usize,
    /// Expired sessions removed.
    pub sessions: usize,
    /// Stale counters removed.
    pub rate_limits: usize,
}

/// Operator cleanup independent of process scheduling.
#[unimock::unimock(api = PrunerMock)]
pub trait Pruner: Send + Sync {
    /// Commit bounded batches until drained or the run budget is exhausted.
    fn prune(&self) -> Result<PruneReport>;
}

/// Composition-root cleanup service with query and clock collaborators.
pub struct AuthPruner {
    /// Transactional query boundary.
    pub store: Arc<dyn Store>,
    /// Stable retention time and monotonic run-budget clock.
    pub runtime: Arc<dyn Runtime>,
    /// Validated configuration, separate from active credential lifetimes.
    pub retention: Retention,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-auth/prune] retention cutoff exceeds clock range")]
struct CutoffOverflow;

fn cutoff(now: DateTime<Utc>, retention: Duration) -> Result<DateTime<Utc>> {
    let duration = TimeDelta::from_std(retention).context("convert auth retention interval")?;
    now.checked_sub_signed(duration)
        .ok_or_else(|| Error::internal(CutoffOverflow))
}

impl Pruner for AuthPruner {
    fn prune(&self) -> Result<PruneReport> {
        let started = self.runtime.monotonic();
        let now = self.runtime.now();
        let link_before = cutoff(now, self.retention.links)?;
        let expires_before = cutoff(now, self.retention.sessions)?;
        let seen_before = expires_before
            .checked_sub_signed(IDLE_LIFETIME)
            .ok_or_else(|| Error::internal(CutoffOverflow))?;
        let rate_before = cutoff(now, self.retention.rate_limits)?;
        let mut report = PruneReport::default();
        let mut tables = [
            (Records::Links, false),
            (Records::DesktopGrants, false),
            (Records::OAuthCodes, false),
            (Records::OAuthLogins, false),
            (Records::Sessions, false),
            (Records::RateLimits, false),
        ];
        loop {
            for (records, exhausted) in &mut tables {
                if *exhausted {
                    continue;
                }
                if remaining(self.runtime.as_ref(), started) < MIN_STATEMENT_BUDGET {
                    return Ok(report);
                }
                let mut deleted = None;
                self.store
                    .transaction(&mut Callback(&mut |queries| {
                        deleted = None;
                        let allowance = remaining(self.runtime.as_ref(), started);
                        if allowance < MIN_STATEMENT_BUDGET {
                            return Ok(());
                        }
                        let batch = PruneBatch {
                            limit: BATCH_SIZE,
                            timeout: allowance.min(STATEMENT_BUDGET),
                        };
                        deleted = Some(match records {
                            Records::Links => queries.prune_magic_links(link_before, batch)?,
                            Records::DesktopGrants => {
                                queries.prune_desktop_grants(link_before, batch)?
                            }
                            Records::OAuthCodes => queries.prune_oauth_codes(link_before, batch)?,
                            Records::OAuthLogins => {
                                queries.prune_oauth_logins(link_before, batch)?
                            }
                            Records::Sessions => {
                                queries.prune_sessions(expires_before, seen_before, batch)?
                            }
                            Records::RateLimits => queries.prune_rate_limits(rate_before, batch)?,
                        });
                        Ok(())
                    }))
                    .context("commit authentication prune batch")?;
                let Some(deleted) = deleted else {
                    return Ok(report);
                };
                match records {
                    Records::Links => report.links += deleted,
                    Records::DesktopGrants => report.desktop_grants += deleted,
                    Records::OAuthCodes => report.oauth_codes += deleted,
                    Records::OAuthLogins => report.oauth_logins += deleted,
                    Records::Sessions => report.sessions += deleted,
                    Records::RateLimits => report.rate_limits += deleted,
                }
                *exhausted = deleted < BATCH_SIZE as usize;
            }
            if tables.iter().all(|(_, exhausted)| *exhausted) {
                return Ok(report);
            }
        }
    }
}

/// Each table gets a committed batch before a backlog receives another turn.
enum Records {
    Links,
    DesktopGrants,
    OAuthCodes,
    OAuthLogins,
    Sessions,
    RateLimits,
}

fn remaining(runtime: &dyn Runtime, started: Duration) -> Duration {
    RUN_BUDGET.saturating_sub(runtime.monotonic().saturating_sub(started))
}

#[cfg(test)]
#[path = "_tests_/prune_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/prune_deadline_tests.rs"]
mod deadline_tests;
