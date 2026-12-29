//! The slots that limit the picture browsers of a server that run at the same
//! time.

use std::sync::Arc;

use tokio::sync::{AcquireError, OwnedSemaphorePermit, Semaphore};

/// The slots of the pictures that run at the same time.
pub struct PictureSlots(Arc<Semaphore>);

/// One slot, which a picture holds until its browser has ended. The slot is
/// free after the drop of its last clone.
#[derive(Clone)]
pub struct PictureSlot {
    _permit: Arc<Result<OwnedSemaphorePermit, AcquireError>>,
}

impl PictureSlots {
    /// Let `limit` pictures run at the same time.
    pub fn new(limit: usize) -> Self {
        Self(Arc::new(Semaphore::new(limit)))
    }

    /// Wait for a free slot. The semaphore never closes, so each call gets its
    /// permit in turn.
    pub async fn take(&self) -> PictureSlot {
        PictureSlot {
            _permit: Arc::new(self.0.clone().acquire_owned().await),
        }
    }
}
