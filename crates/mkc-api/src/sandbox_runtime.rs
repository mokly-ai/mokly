//! The branch sandbox worker of one API process: its composition and its hand-off at shutdown.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use mkc_agent_sandboxes::clock::TokioClock;
use mkc_agent_sandboxes::codes::ConnectCodeIssuer;
use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_agent_sandboxes::worker::{SandboxWorker, Stop, WorkerParts};
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_config::branch_sandboxes::BranchSandboxSettings;
use mkc_github_interface::credentials::Tokens;
use mkc_publications::build_worker::service::BuildShutdown;
use mkc_store_interface::store::Store;

use crate::branch_providers::BranchProviderFactory;
use crate::error::Result;
use crate::github_runtime::WorkerLoop;

/// How long a shutdown waits for the sandbox jobs to give back their claims.
const HANDOFF_LIMIT: Duration = Duration::from_secs(15);

/// What the sandbox worker takes from the rest of the composition.
pub(crate) struct SandboxComposition<'a> {
    /// The branch sandbox settings, absent in a deployment without branch sandboxes.
    pub(crate) settings: Option<&'a BranchSandboxSettings>,
    /// The factory of the provider of the branch sandboxes.
    pub(crate) providers: &'a dyn BranchProviderFactory,
    /// The App's installation tokens, absent without the GitHub settings.
    pub(crate) tokens: Option<Arc<dyn Tokens>>,
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
    pub(crate) codes: Arc<dyn ConnectCodeIssuer>,
    pub(crate) entitlements: Arc<dyn Entitlements>,
    pub(crate) turns: Option<Arc<dyn SandboxTurns>>,
    /// The API origin, which never ends with a slash.
    pub(crate) api_origin: &'a str,
}

/// Compose the worker when the deployment has the branch sandbox settings and GitHub.
pub(crate) fn compose(parts: SandboxComposition<'_>) -> Result<Option<Arc<dyn SandboxWorker>>> {
    let (Some(settings), Some(tokens)) = (parts.settings, parts.tokens) else {
        return Ok(None);
    };
    let provider = parts.providers.create(settings)?;
    let worker = WorkerParts {
        store: parts.store,
        runtime: parts.runtime,
        clock: Arc::new(TokioClock),
        provider,
        tokens,
        codes: parts.codes,
        turns: parts.turns,
        entitlements: parts.entitlements,
        per_process: settings.per_process,
        api_origin: parts.api_origin.to_owned(),
    }
    .compose();
    Ok(Some(worker))
}

/// The sandbox worker of one process. At the shutdown it stops claiming, stops its jobs and
/// gives back their claims, within the hand-off limit. Without a worker, it waits for the
/// shutdown.
pub(crate) struct SandboxWorkerLoop {
    pub(crate) worker: Option<Arc<dyn SandboxWorker>>,
    pub(crate) shutdown: BuildShutdown,
}

impl WorkerLoop for SandboxWorkerLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(worker) = &self.worker else {
                return self.shutdown.wait().await;
            };
            let shutdown = self.shutdown.clone();
            let stop: Stop = Box::pin(async move { shutdown.wait().await });
            tokio::select! {
                () = worker.run(stop) => {},
                () = self.handoff_deadline() => tracing::warn!("branch sandbox shutdown hand-off reached its time limit"),
            }
        })
    }
}

impl SandboxWorkerLoop {
    async fn handoff_deadline(&self) {
        self.shutdown.wait().await;
        tokio::time::sleep(HANDOFF_LIMIT).await;
    }
}
