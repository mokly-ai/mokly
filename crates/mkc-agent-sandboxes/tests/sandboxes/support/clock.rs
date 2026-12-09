//! The paused Tokio clock as the time of the runtime.

use std::sync::atomic::{AtomicI64, Ordering};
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
/// clock, plus the time that the provider calls of the test took, so the worker's waits and its
/// time move together.
pub(crate) struct PausedRuntime {
    origin: Instant,
    /// The milliseconds that the provider calls of the test took.
    spent: AtomicI64,
}

impl PausedRuntime {
    /// Start the runtime's time at the base time. Call it inside a test with a paused clock.
    pub(crate) fn new() -> Self {
        Self {
            origin: Instant::now(),
            spent: AtomicI64::new(0),
        }
    }

    /// Advance the paused clock until the runtime's time is `at`.
    pub(crate) async fn advance_to(&self, at: DateTime<Utc>) {
        tokio::time::advance((at - self.now()).to_std().unwrap()).await;
    }

    /// Let a provider call of a mock take `delta`: the runtime's time moves on at once. The paused
    /// clock stays, so no wait of the worker ends during the call.
    pub(crate) fn spend(&self, delta: TimeDelta) {
        self.spent
            .fetch_add(delta.num_milliseconds(), Ordering::SeqCst);
    }
}

impl Runtime for PausedRuntime {
    fn now(&self) -> DateTime<Utc> {
        let spent = TimeDelta::milliseconds(self.spent.load(Ordering::SeqCst));
        base() + TimeDelta::from_std(self.origin.elapsed()).unwrap() + spent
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
