//! Shared delay sequence for exchange and socket retries.

use std::time::Duration;

use async_trait::async_trait;

use super::lines::Lines;

const FIRST: Duration = Duration::from_secs(1);
const LIMIT: Duration = Duration::from_secs(30);

/// Wait between attempts. Tests can observe a wait without using real time.
#[async_trait]
pub trait Pause: Send + Sync {
    /// Wait for the requested delay.
    async fn wait(&self, delay: Duration);
}

/// Pause using the Tokio clock.
pub struct TokioPause;

#[async_trait]
impl Pause for TokioPause {
    async fn wait(&self, delay: Duration) {
        tokio::time::sleep(delay).await;
    }
}

/// Choose the random part of a link retry delay.
#[cfg_attr(test, unimock::unimock(api = JitterMock))]
pub trait Jitter: Send + Sync {
    /// Choose a number of nanoseconds from zero through the ceiling.
    fn nanos(&self, ceiling: u64) -> u64;
}

/// Sample a uniform offset for each retry.
pub struct RandomJitter;

impl Jitter for RandomJitter {
    fn nanos(&self, ceiling: u64) -> u64 {
        rand::random_range(0..=ceiling)
    }
}

/// Exponential delay up to 30 seconds, before jitter or an external floor.
pub(super) struct Backoff(Duration);

impl Default for Backoff {
    fn default() -> Self {
        Self(FIRST)
    }
}

impl Backoff {
    pub(super) fn reset(&mut self) {
        self.0 = FIRST;
    }

    pub(super) fn next(&mut self) -> Duration {
        let delay = self.0;
        self.0 = (delay * 2).min(LIMIT);
        delay
    }

    pub(super) fn with_jitter(&mut self, jitter: &dyn Jitter, floor: Option<Duration>) -> Duration {
        let delay = self.next();
        let half = delay / 2;
        let ceiling = u64::from(half.subsec_nanos()) + half.as_secs() * 1_000_000_000;
        let offset = Duration::from_nanos(jitter.nanos(ceiling).min(ceiling));
        (half + offset).max(floor.unwrap_or_default())
    }
}

pub(super) struct Retry<'a> {
    pub(super) pause: &'a dyn Pause,
    pub(super) jitter: &'a dyn Jitter,
    pub(super) lines: Lines<'a>,
}

impl Retry<'_> {
    pub(super) async fn wait(&self, backoff: &mut Backoff, floor: Option<Duration>) {
        let delay = backoff.with_jitter(self.jitter, floor);
        self.lines.reconnecting(delay);
        self.pause.wait(delay).await;
    }
}

#[cfg(test)]
#[path = "_tests_/backoff_tests.rs"]
mod backoff_tests;
