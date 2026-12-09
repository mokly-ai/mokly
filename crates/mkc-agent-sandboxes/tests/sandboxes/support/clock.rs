//! The paused Tokio clock as the time of the runtime.

use std::time::Duration;

use chrono::{DateTime, TimeDelta, TimeZone, Utc};
use mkc_auth::runtime::Runtime;
use mkc_store_interface::error::Result;
use tokio::time::Instant;
use uuid::Uuid;

/// The time at which each test starts.
pub(crate) fn base() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, 1, 9, 0, 0).unwrap()
}

/// The time `seconds` after the start of the test.
pub(crate) fn time(seconds: i64) -> DateTime<Utc> {
    base() + TimeDelta::seconds(seconds)
}

/// The time `milliseconds` after the start of the test.
pub(crate) fn millis(milliseconds: i64) -> DateTime<Utc> {
    base() + TimeDelta::milliseconds(milliseconds)
}

/// The runtime of the tests. Its time is the start time plus the advance of the paused Tokio
/// clock, so the worker's waits and its time move together.
pub(crate) struct PausedRuntime {
    origin: Instant,
}

impl PausedRuntime {
    /// Start the runtime's time at the base time. Call it inside a test with a paused clock.
    pub(crate) fn new() -> Self {
        Self {
            origin: Instant::now(),
        }
    }

    /// Advance the paused clock until the runtime's time is `at`.
    pub(crate) async fn advance_to(&self, at: DateTime<Utc>) {
        tokio::time::advance((at - self.now()).to_std().unwrap()).await;
    }
}

impl Runtime for PausedRuntime {
    fn now(&self) -> DateTime<Utc> {
        base() + TimeDelta::from_std(self.origin.elapsed()).unwrap()
    }

    fn monotonic(&self) -> Duration {
        self.origin.elapsed()
    }

    fn id(&self) -> Uuid {
        Uuid::now_v7()
    }

    fn secret(&self) -> Result<String> {
        Ok("0".repeat(64))
    }
}
