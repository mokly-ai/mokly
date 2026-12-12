//! The shared polling loop of the API's simple worker loops.
//!
//! A polling loop runs one pass of its worker on the blocking pool, logs a
//! pass whose task fails or panics, pauses on the injected clock, and
//! repeats. Without a worker it waits forever, so that it never stops the
//! server.

use std::future::{self, Future};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use crate::check_runtime::CheckClock;
use crate::github_runtime::WorkerLoop;

/// One pass of a worker that a polling loop runs.
#[cfg_attr(test, unimock::unimock(api = WorkerPassMock))]
pub(crate) trait WorkerPass: Send + Sync {
    /// Run one pass. The pass may block, and it logs its own failures.
    fn run_once(&self);
}

/// A worker loop that runs one pass, then pauses, again and again.
pub(crate) struct PollingLoop {
    /// The worker's pass, or `None` when the API has no such worker.
    pub(crate) pass: Option<Arc<dyn WorkerPass>>,
    /// The clock of the pauses.
    pub(crate) clock: Arc<dyn CheckClock>,
    /// The pause after each pass.
    pub(crate) pause: Duration,
    /// The name of the loop in its error log, which reads
    /// `{name} task failed`.
    pub(crate) name: &'static str,
}

impl WorkerLoop for PollingLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(pass) = &self.pass else {
                return future::pending().await;
            };
            loop {
                let pass = pass.clone();
                if let Err(error) = tokio::task::spawn_blocking(move || pass.run_once()).await {
                    tracing::error!(?error, "{} task failed", self.name);
                }
                self.clock.sleep(self.pause).await;
            }
        })
    }
}

#[cfg(test)]
#[path = "_tests_/polling_loop_tests.rs"]
mod tests;
