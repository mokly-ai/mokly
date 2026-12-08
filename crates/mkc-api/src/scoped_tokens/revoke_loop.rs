//! The revoke loop of the turns' scoped GitHub tokens beside the API workers.

use std::future::{self, Future};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use crate::github_runtime::WorkerLoop;

use super::revoker::ScopedTokenRevoker;

/// Revoke the scoped tokens that the turns no longer need, one pass after
/// each pause.
///
/// Without a revoker the loop waits forever, so that it never stops the
/// server.
pub(crate) struct ScopedTokenRevokeLoop {
    /// The revoker, or `None` without the GitHub settings or the key ring of
    /// `MKC_SECRET_KEYS`.
    pub(crate) revoker: Option<Arc<dyn ScopedTokenRevoker>>,
    /// The pause after each pass.
    pub(crate) interval: Duration,
}

impl WorkerLoop for ScopedTokenRevokeLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(revoker) = &self.revoker else {
                return future::pending().await;
            };
            loop {
                let revoker = revoker.clone();
                if let Err(error) = tokio::task::spawn_blocking(move || revoker.run_once()).await {
                    tracing::error!(?error, "scoped GitHub token revoke task failed");
                }
                tokio::time::sleep(self.interval).await;
            }
        })
    }
}
