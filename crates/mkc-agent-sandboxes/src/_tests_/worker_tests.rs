//! The loops of the worker on the paused clock, with mocked passes, reconciler and store.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::time::Duration;

use chrono::{TimeZone, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::store::StoreMock;
use tokio::sync::oneshot;
use unimock::{MockFn, Unimock, matching};

use crate::clock::TokioClock;
use crate::jobs::service::{JobParts, JobRunner};
use crate::passes::service::SandboxPassesMock;
use crate::reconciler::SandboxReconcilerMock;

use super::{SandboxWorker, WorkerLoops};

#[tokio::test(start_paused = true)]
async fn the_worker_runs_the_passes_each_minute_and_the_reconciler_every_five_minutes() {
    let mocks = Unimock::new((
        SandboxPassesMock::run_once
            .each_call(matching!())
            .answers(&|_| ())
            .n_times(6),
        SandboxReconcilerMock::reconcile
            .each_call(matching!())
            .answers(&|_| Ok(0))
            .n_times(2),
        StoreMock::transaction
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        RuntimeMock::now
            .each_call(matching!())
            .returns(Utc.with_ymd_and_hms(2026, 12, 1, 9, 0, 0).unwrap()),
    ));
    let jobs = JobRunner::new(JobParts {
        store: Arc::new(mocks.clone()),
        runtime: Arc::new(mocks.clone()),
        clock: Arc::new(TokioClock),
        provider: Arc::new(mocks.clone()),
        tokens: Arc::new(mocks.clone()),
        codes: Arc::new(mocks.clone()),
        turns: None,
        per_process: 1,
        api_origin: "https://api.mokly.test".into(),
    });
    let worker = WorkerLoops {
        jobs: Arc::new(jobs),
        passes: Arc::new(mocks.clone()),
        reconciler: Arc::new(mocks.clone()),
        clock: Arc::new(TokioClock),
    };
    let (stop, stopped) = oneshot::channel::<()>();
    let running = tokio::spawn(async move {
        worker
            .run(Box::pin(async move {
                let _ = stopped.await;
            }))
            .await;
    });

    tokio::time::sleep(Duration::from_secs(330)).await;
    let _ = stop.send(());
    running.await.unwrap();
}
