//! The title worker's loop: a run at once after each wake from a start, else a poll.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use tokio::sync::Notify;

use crate::check_runtime::CheckClock;
use crate::github_runtime::WorkerLoop;

use super::worker::TitleWorker;

/// The title loop of one API replica. It runs again at once while sessions wait, and else
/// waits for a wake from a start or for the poll interval, whichever comes first.
pub(crate) struct TitleWorkerLoop {
    pub(crate) worker: Arc<dyn TitleWorker>,
    /// Signalled by each start after its transaction commits.
    pub(crate) wake: Arc<Notify>,
    pub(crate) clock: Arc<dyn CheckClock>,
    /// The poll interval; production polls every 30 seconds.
    pub(crate) interval: Duration,
}

impl WorkerLoop for TitleWorkerLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            loop {
                let worker = self.worker.clone();
                match tokio::task::spawn_blocking(move || worker.run_once()).await {
                    Ok(Ok(true)) => continue,
                    Ok(Ok(false)) => {}
                    Ok(Err(error)) => tracing::error!(?error, "session title worker failed"),
                    Err(error) => tracing::error!(?error, "session title worker task failed"),
                }
                tokio::select! {
                    () = self.wake.notified() => {}
                    () = self.clock.sleep(self.interval) => {}
                }
            }
        })
    }
}
