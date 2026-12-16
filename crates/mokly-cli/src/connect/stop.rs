//! Stop tokens for graceful and forced shutdown.

use std::sync::{Arc, OnceLock};
use std::time::Duration;

use mokly_sidecar::workers::Clock;
use tokio_util::sync::CancellationToken;

use super::signals::StopSignals;

/// Signals that arrive less than this interval after the first count as copies.
pub const SIGNAL_COPY_WINDOW: Duration = Duration::from_millis(1_000);

/// The first signal requests a goodbye. A later signal forces exit once the window ends.
#[derive(Clone, Default)]
pub struct Stop {
    /// Cancelled when the command must begin orderly shutdown.
    pub(crate) requested: CancellationToken,
    /// Cancelled when orderly shutdown must end at once.
    pub(crate) forced: CancellationToken,
    outside: Option<Arc<OutsideRequest>>,
}

struct OutsideRequest {
    clock: Arc<dyn Clock>,
    time: OnceLock<u64>,
}

impl Stop {
    /// Give outside requests the same monotonic clock as signal delivery.
    pub(crate) fn with_clock(clock: Arc<dyn Clock>) -> Self {
        Self {
            outside: Some(Arc::new(OutsideRequest {
                clock,
                time: OnceLock::new(),
            })),
            ..Self::default()
        }
    }

    /// Follow the signal source until a signal forces exit or the source ends.
    pub(crate) async fn follow(&self, signals: &mut dyn StopSignals) {
        let first = match &self.outside {
            Some(outside) => tokio::select! {
                biased;
                _ = self.requested.cancelled() => outside.time.get().copied(),
                first = signals.next() => first,
            },
            None => signals.next().await,
        };
        let Some(first) = first else {
            return;
        };
        self.requested.cancel();
        while let Some(delivered) = signals.next().await {
            if Duration::from_millis(delivered.saturating_sub(first)) >= SIGNAL_COPY_WINDOW {
                self.force();
                return;
            }
        }
    }

    /// Request orderly shutdown of the link and the serve process.
    pub fn request(&self) {
        if let Some(outside) = &self.outside {
            outside.time.get_or_init(|| outside.clock.now_ms());
        }
        self.requested.cancel();
    }

    /// Force termination of any owned process tree and end the command.
    pub fn force(&self) {
        self.forced.cancel();
    }
}

#[cfg(test)]
#[path = "_tests_/stop_tests.rs"]
mod stop_tests;
