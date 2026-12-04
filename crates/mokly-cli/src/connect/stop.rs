//! Stop tokens for graceful and forced shutdown.

use tokio_util::sync::CancellationToken;

use super::signals::StopSignals;

/// The first signal requests a goodbye. The second signal forces exit.
#[derive(Clone, Default)]
pub struct Stop {
    pub(super) requested: CancellationToken,
    pub(super) forced: CancellationToken,
}

impl Stop {
    /// Request a stop on the first signal and force it on the second.
    pub(super) async fn follow(&self, signals: &mut dyn StopSignals) {
        if signals.next().await {
            self.request();
            if signals.next().await {
                self.force();
            }
        }
    }

    /// Request orderly shutdown of the link and the serve process.
    pub fn request(&self) {
        self.requested.cancel();
    }

    /// Force termination of any owned process tree and end the command.
    pub fn force(&self) {
        self.forced.cancel();
    }
}
