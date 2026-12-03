//! Detach and drop preserve a sandbox after launch intent.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use futures_util::poll;
use mkc_build_interface::error::Result;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::BuildStep;
use mkc_build_interface::runner::{BuildRunControl, BuildRunResult, BuildRunner};
use tokio::sync::Notify;
use tokio::task::yield_now;
use unimock::Unimock;
use uuid::Uuid;

use crate::runner::SandboxBuildRunner;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures;
use super::publish_script::{PublishScript, content, missing};
use super::resume_support::{destroy, files, request, runner};
use super::script::complete;
use super::support::{Harness, capabilities};

#[tokio::test(start_paused = true)]
async fn first_run_can_detach_after_the_supervisor_launches() {
    let polling = Arc::new(Notify::new());
    let reading = polling.clone();
    let script = PublishScript::new(move |_, _| {
        reading.notify_one();
        Err(missing())
    });
    let mut calls = complete();
    let last = calls.pop().unwrap();
    calls.push(last.supervised_by(script));
    let harness = Harness::with_detach(fixtures::request(), calls);
    let runner = SandboxBuildRunner::new(
        capabilities(harness.backend.clone()),
        harness.clock.clone(),
        "test-builds".into(),
    )
    .unwrap();
    let signal = Arc::new(DetachSignal::default());
    let mut run = runner.run_detachable(
        harness.request.clone(),
        harness.sink.clone(),
        signal.clone(),
    );
    tokio::select! {
        () = polling.notified() => {},
        result = &mut run => panic!("expected to reach supervised polling, got {result:?}"),
    }
    signal.0.notify_one();
    let result = run.await;
    assert!(matches!(result, BuildRunResult::Detached), "{result:?}");
    assert_eq!(harness.destroys.load(Ordering::SeqCst), 0);
}

#[tokio::test(start_paused = true)]
async fn detach_waits_for_the_in_flight_write_and_discards_queued_output() {
    let request = request(0, 0);
    let reads = Arc::new(AtomicUsize::new(0));
    let count = reads.clone();
    let script = PublishScript::new(move |file, read| {
        count.fetch_add(1, Ordering::SeqCst);
        match file {
            EXIT_FILE => Err(missing()),
            HEARTBEAT_FILE => Ok(content(read, b"1\n")),
            _ if file == OUTPUT_FILES[0] => Ok(content(read, b"stdout\n")),
            _ => Ok(content(read, b"stderr\n")),
        }
    });
    let runner = runner(files(&request, script));
    let sink = Arc::new(InFlightSink::default());
    let signal = Arc::new(DetachSignal::default());
    let mut run = runner.resume(request, sink.clone(), Some(signal.clone()));
    tokio::select! {
        () = sink.writing.notified() => {},
        result = &mut run => panic!("expected an in-flight sink write, got {result:?}"),
    }
    signal.0.notify_one();
    assert!(
        poll!(run.as_mut()).is_pending(),
        "detach must wait for the in-flight write"
    );
    let reads_at_detach = reads.load(Ordering::SeqCst);
    sink.release.notify_one();
    let result = run.await;
    assert!(matches!(result, BuildRunResult::Detached), "{result:?}");
    assert_eq!(reads.load(Ordering::SeqCst), reads_at_detach);
    assert_eq!(*sink.written.lock().unwrap(), [BuildStream::Stdout]);
}

#[tokio::test(start_paused = true)]
async fn dropping_a_polled_resume_keeps_the_existing_sandbox() {
    let request = request(0, 0);
    let polling = Arc::new(Notify::new());
    let reading = polling.clone();
    let destroyed = Arc::new(Notify::new());
    let script = PublishScript::new(move |_, _| {
        reading.notify_one();
        Err(missing())
    });
    let runner = runner((files(&request, script), destroy(destroyed.clone())));
    let (build, operation, provider) = (
        request.build_id,
        request.attempt_operation_id,
        request.sandbox_provider_ref.clone(),
    );
    {
        let mut run = runner.resume(request, Arc::new(Unimock::new(())), None);
        tokio::select! {
            () = polling.notified() => {},
            result = &mut run => panic!("expected resume to be polling, got {result:?}"),
        }
    }
    yield_now().await;
    assert!(poll!(Box::pin(destroyed.notified()).as_mut()).is_pending());
    runner
        .destroy_retained_sandbox(build, operation, provider)
        .await;
    assert!(poll!(Box::pin(destroyed.notified()).as_mut()).is_ready());
}

#[derive(Default)]
struct DetachSignal(Notify);

#[async_trait]
impl BuildRunControl for DetachSignal {
    async fn publish_launch_intended(&self) -> Result<()> {
        Ok(())
    }

    async fn detach_requested(&self) {
        self.0.notified().await;
    }
}

#[derive(Default)]
struct InFlightSink {
    writing: Notify,
    release: Notify,
    written: Mutex<Vec<BuildStream>>,
}

#[async_trait]
impl BuildLogSink for InFlightSink {
    async fn sandbox_acquired(&self, _: Uuid, _: &str) -> Result<()> {
        panic!("resume must not register a new sandbox")
    }

    async fn step_started(&self, _: Uuid, _: BuildStep) -> Result<()> {
        panic!("resume must not record step progress")
    }

    async fn write(&self, chunk: BuildLogChunk) -> Result<()> {
        if self.written.lock().unwrap().is_empty() {
            self.writing.notify_one();
            self.release.notified().await;
        }
        self.written.lock().unwrap().push(chunk.stream);
        Ok(())
    }
}
