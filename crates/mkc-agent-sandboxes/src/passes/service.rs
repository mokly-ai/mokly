//! The minute passes of one process and what they need from the API.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_store_interface::store::Store;

use crate::turns::SandboxTurns;

use super::{idle, lost, meter, renewal};

/// The passes that the worker runs each minute.
#[unimock::unimock(api = SandboxPassesMock)]
#[async_trait]
pub trait SandboxPasses: Send + Sync {
    /// Run the idle, lost, renewal and meter passes once, at the runtime's current time. A pass
    /// that fails is logged, and the next run tries again.
    async fn run_once(&self);
}

/// The minute passes over the store and the provider.
pub struct MinutePasses {
    /// The store of the records, their links, their intervals and the usage ledger.
    pub store: Arc<dyn Store>,
    /// The current time and new job IDs.
    pub runtime: Arc<dyn Runtime>,
    /// The provider of the branch sandboxes.
    pub provider: Arc<dyn BranchSandboxProvider>,
    /// The pools that pay for the sandbox time.
    pub entitlements: Arc<dyn Entitlements>,
    /// The turn actions of the API, when it can run turns.
    pub turns: Option<Arc<dyn SandboxTurns>>,
}

#[async_trait]
impl SandboxPasses for MinutePasses {
    async fn run_once(&self) {
        if let Err(error) = idle::run(self).await {
            tracing::error!(?error, "the sandbox idle pass failed");
        }
        if let Err(error) = lost::run(self).await {
            tracing::error!(?error, "the sandbox lost pass failed");
        }
        if let Err(error) = renewal::run(self).await {
            tracing::error!(?error, "the sandbox renewal pass failed");
        }
        if let Err(error) = meter::run(self).await {
            tracing::error!(?error, "the sandbox meter pass failed");
        }
    }
}
