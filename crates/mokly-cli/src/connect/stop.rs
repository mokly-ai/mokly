//! Stop tokens for graceful and forced shutdown.

use tokio_util::sync::CancellationToken;

/// The first signal requests a goodbye. The second signal forces exit.
#[derive(Clone, Default)]
pub struct Stop {
    pub(super) requested: CancellationToken,
    pub(super) forced: CancellationToken,
}

impl Stop {
    /// Request orderly shutdown of the link and the serve process.
    pub fn request(&self) {
        self.requested.cancel();
    }

    /// Force termination of any owned process tree and end the command.
    pub fn force(&self) {
        self.forced.cancel();
    }
}
