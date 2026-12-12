//! The waits of the worker, behind a trait so that tests control time.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

/// The waits of the job loop, the claim renewal, the link wait and the passes.
///
/// The current time comes from the runtime of `mkc-auth`.
#[unimock::unimock(api = ClockMock)]
pub trait Clock: Send + Sync {
    /// Wait for `duration`.
    fn sleep(&self, duration: Duration) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;
}

/// The Tokio timer of the composition root.
pub struct TokioClock;

impl Clock for TokioClock {
    fn sleep(&self, duration: Duration) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(tokio::time::sleep(duration))
    }
}
