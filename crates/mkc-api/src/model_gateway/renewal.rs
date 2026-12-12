//! The login renewal loop of the model gateway beside the API workers.

use std::future::{self, Future};
use std::pin::Pin;
use std::sync::Arc;

use runner_sidecar::Gateway;

use crate::github_runtime::WorkerLoop;

/// Renew the gateway's idle logins while the API serves.
///
/// Without a gateway the loop waits forever, so that it never stops the
/// server.
pub(crate) struct LoginRenewalLoop {
    /// The composed gateway, or `None` when no login key is configured.
    pub(crate) gateway: Option<Arc<Gateway>>,
}

impl WorkerLoop for LoginRenewalLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(gateway) = &self.gateway else {
                return future::pending().await;
            };
            gateway.renew_logins().await;
        })
    }
}
