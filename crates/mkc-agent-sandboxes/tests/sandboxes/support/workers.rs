//! The job loop, the passes and the reconciler over the fixture and the mocks.

use std::sync::Arc;
use std::time::Duration;

use chrono::TimeDelta;
use mkc_agent_sandboxes::clock::TokioClock;
use mkc_agent_sandboxes::jobs::service::{JobParts, JobRunner, SandboxJobs};
use mkc_agent_sandboxes::passes::service::MinutePasses;
use mkc_agent_sandboxes::reconciler::InventoryReconciler;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::DatabaseEntitlements;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use unimock::Unimock;

use super::database::Fixture;
use super::requests::API_ORIGIN;

/// A job loop that runs in its own task.
pub(crate) struct JobLoop {
    stop: oneshot::Sender<()>,
    task: JoinHandle<()>,
}

impl JobLoop {
    /// Stop the loop and wait until it returns, with its jobs stopped and their mocks dropped.
    pub(crate) async fn stop(self) {
        let _ = self.stop.send(());
        self.task.await.unwrap();
    }
}

/// Start the job loop of one process with the cap `per_process`. The provider, the GitHub
/// tokens and the connect codes are the mocks.
pub(crate) fn start_jobs(fixture: &Fixture, mocks: &Unimock, per_process: usize) -> JobLoop {
    let jobs = JobRunner::new(JobParts {
        store: fixture.store.clone(),
        runtime: fixture.runtime.clone(),
        clock: Arc::new(TokioClock),
        provider: Arc::new(mocks.clone()),
        tokens: Arc::new(mocks.clone()),
        codes: Arc::new(mocks.clone()),
        turns: None,
        per_process,
        api_origin: API_ORIGIN.into(),
    });
    let (stop, stopped) = oneshot::channel::<()>();
    let task = tokio::spawn(async move {
        jobs.run(Box::pin(async move {
            let _ = stopped.await;
        }))
        .await;
    });
    JobLoop { stop, task }
}

/// The minute passes with the real entitlements and the mocked provider.
pub(crate) fn passes(fixture: &Fixture, mocks: &Unimock) -> MinutePasses {
    MinutePasses {
        store: fixture.store.clone(),
        runtime: fixture.runtime.clone(),
        provider: Arc::new(mocks.clone()),
        entitlements: Arc::new(DatabaseEntitlements::default()),
        turns: None,
    }
}

/// The reconciler with the mocked provider.
pub(crate) fn reconciler(fixture: &Fixture, mocks: &Unimock) -> InventoryReconciler {
    InventoryReconciler {
        store: fixture.store.clone(),
        provider: Arc::new(mocks.clone()),
    }
}

/// Let the paused clock run until `done` holds. Fail after an hour of paused time.
pub(crate) async fn until(fixture: &Fixture, what: &str, mut done: impl FnMut() -> bool) {
    let deadline = fixture.runtime.now() + TimeDelta::hours(1);
    while !done() {
        assert!(
            fixture.runtime.now() < deadline,
            "{what} did not happen within an hour of paused time"
        );
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
}
