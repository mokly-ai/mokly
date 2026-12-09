//! The times and the counts of the sandbox lifecycle.

use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};

/// The time `delta` after `at`, or the last time when that overflows.
pub(crate) fn after(at: DateTime<Utc>, delta: TimeDelta) -> DateTime<Utc> {
    at.checked_add_signed(delta)
        .unwrap_or(DateTime::<Utc>::MAX_UTC)
}

/// The time `delta` before `at`, or the first time when that overflows.
pub(crate) fn before(at: DateTime<Utc>, delta: TimeDelta) -> DateTime<Utc> {
    at.checked_sub_signed(delta)
        .unwrap_or(DateTime::<Utc>::MIN_UTC)
}

/// How long a claim holds a job without a renewal.
pub(crate) const CLAIM: TimeDelta = TimeDelta::seconds(60);

/// How often a running job renews its claim.
pub(crate) const CLAIM_RENEWAL: Duration = Duration::from_secs(20);

/// The pause of the job loop after a claim, unless a job ends first.
pub(crate) const CLAIM_INTERVAL: Duration = Duration::from_secs(2);

/// The claims of one job before it gives up.
pub(crate) const ATTEMPTS: i32 = 3;

/// How long a start or a resume waits for the record's link to come online.
pub(crate) const LINK_WAIT: TimeDelta = TimeDelta::minutes(3);

/// The pause between two reads of the record's link while a job waits for it.
pub(crate) const LINK_POLL: Duration = Duration::from_secs(5);

/// The time limit of the dependency install.
pub(crate) const INSTALL_LIMIT: Duration = Duration::from_secs(600);

/// The idle time after which a running sandbox pauses.
pub(crate) const IDLE_AFTER: TimeDelta = TimeDelta::minutes(10);

/// The offline time of its link after which a running sandbox is checked for a loss.
pub(crate) const OFFLINE_AFTER: TimeDelta = TimeDelta::minutes(5);

/// The age of the last renewal of the provider timeout after which it is renewed again.
pub(crate) const RENEW_AFTER: TimeDelta = TimeDelta::minutes(5);

/// The pause between two runs of the minute passes.
pub(crate) const PASS_INTERVAL: Duration = Duration::from_secs(60);

/// The pause between two runs of the reconciler.
pub(crate) const RECONCILE_INTERVAL: Duration = Duration::from_secs(300);

/// The most intervals that one meter pass charges; the others wait for the next pass.
pub(crate) const METER_BATCH: i64 = 500;
