//! Terminal records and final output share the first-run and resume rules.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use chrono::TimeDelta;
use mkc_build_interface::error::Result as BuildResult;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use mkc_build_interface::runner::{BuildRunResult, BuildRunner};
use sandbox_interface::{
    BackendFileContent, BackendReadFileRequest, BackendWriteFileRequest, Error, Result,
    SandboxFiles,
};
use tokio::time::{Instant, sleep, sleep_until};
use unimock::Unimock;
use uuid::Uuid;

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures::now;
use super::publish_script::{PublishScript, content, missing};
use super::resume_support::{files, recording_sink, request, runner};

#[tokio::test(start_paused = true)]
async fn an_exit_read_crosses_the_cutoff_and_the_sink_can_still_deliver_its_tail() {
    let mut request = request(0, 0);
    request.deadline_at = now() + TimeDelta::seconds(2);
    let mut runner = runner(());
    runner.sandbox.files = Arc::new(DelayedExit(Instant::now() + Duration::from_secs(4)));
    let (sink, chunks) = recording_sink();
    let result = runner
        .resume(request, Arc::new(SlowExitLine(sink)), None)
        .await;
    assert!(
        matches!(result, BuildRunResult::Finished(BuildOutcome::Completed)),
        "{result:?}"
    );
    let output = chunks.lock().unwrap();
    assert_eq!(
        output
            .iter()
            .map(|chunk| (chunk.stream, chunk.bytes.as_slice()))
            .collect::<Vec<_>>(),
        [
            (BuildStream::Stdout, b"drained\n".as_slice()),
            (BuildStream::System, b"exit 0\n".as_slice()),
        ]
    );
}

#[tokio::test(start_paused = true)]
async fn a_late_resume_retries_a_failed_read_and_recovers_the_exit() {
    let mut request = request(0, 0);
    request.deadline_at = now() - TimeDelta::seconds(1);
    let mut tried = false;
    let script = PublishScript::new(move |file, read| match file {
        EXIT_FILE if !tried => {
            tried = true;
            Err(Error::internal_message("terminal record unavailable"))
        }
        EXIT_FILE => Ok(content(read, b"0\n")),
        HEARTBEAT_FILE => Ok(content(read, b"1\n")),
        _ => Ok(content(read, b"")),
    });
    let (sink, chunks) = recording_sink();
    let result = runner(files(&request, script))
        .resume(request, sink, None)
        .await;
    assert!(
        matches!(result, BuildRunResult::Finished(BuildOutcome::Completed)),
        "{result:?}"
    );
    assert_eq!(chunks.lock().unwrap()[0].bytes, b"exit 0\n");
}

#[tokio::test(start_paused = true)]
async fn an_unavailable_terminal_record_is_infrastructure_at_the_grace_limit() {
    let mut request = request(0, 0);
    request.deadline_at = now();
    let script = PublishScript::new(|file, _| match file {
        EXIT_FILE => Err(Error::internal_message("terminal record unavailable")),
        _ => Err(missing()),
    });
    let runner = runner(files(&request, script));
    let result = runner
        .resume(request, Arc::new(Unimock::new(())), None)
        .await;
    let BuildRunResult::Finished(BuildOutcome::Infrastructure(error)) = result else {
        panic!("expected a record read failure, got {result:?}");
    };
    assert!(matches!(
        error.source_ref().downcast_ref::<Failure>(),
        Some(Failure::SupervisorRecordRead)
    ));
}

#[tokio::test(start_paused = true)]
async fn a_timeout_record_drains_safe_output_and_logs_the_time_limit() {
    let request = request(0, 0);
    let script = PublishScript::new(|file, read| {
        let bytes = match file {
            EXIT_FILE => b"timeout\n".as_slice(),
            _ if file == OUTPUT_FILES[0] => b"safe\nmkb_abcd",
            _ => b"",
        };
        Ok(content(read, bytes))
    });
    let (sink, chunks) = recording_sink();
    let result = runner(files(&request, script))
        .resume(request, sink, None)
        .await;
    assert!(
        matches!(
            result,
            BuildRunResult::Finished(BuildOutcome::TimedOut {
                step: BuildStep::Publish,
                budget: BuildBudget::Deadline,
            })
        ),
        "{result:?}"
    );
    let output = chunks.lock().unwrap();
    assert_eq!(
        output
            .iter()
            .map(|chunk| (
                chunk.stream,
                chunk.file_offsets.clone(),
                chunk.bytes.as_slice()
            ))
            .collect::<Vec<_>>(),
        [
            (BuildStream::Stdout, Some(0..5), b"safe\n".as_slice()),
            (
                BuildStream::System,
                None,
                b"stopped at the time limit\n".as_slice()
            ),
        ]
    );
}

struct DelayedExit(Instant);

#[async_trait]
impl SandboxFiles for DelayedExit {
    async fn read_file(&self, read: BackendReadFileRequest) -> Result<BackendFileContent> {
        let (_, file) = read.path.split_once('/').unwrap();
        let bytes = match file {
            EXIT_FILE => {
                sleep_until(self.0).await;
                b"0\n".as_slice()
            }
            _ if file == OUTPUT_FILES[0] && Instant::now() >= self.0 => b"drained\n",
            _ => b"",
        };
        Ok(content(&read, bytes))
    }

    async fn write_file(&self, _: BackendWriteFileRequest) -> Result<()> {
        panic!("resume must only read files");
    }
}

struct SlowExitLine(Arc<dyn BuildLogSink>);

#[async_trait]
impl BuildLogSink for SlowExitLine {
    async fn sandbox_acquired(&self, _: Uuid, _: &str) -> BuildResult<()> {
        panic!("resume must use the existing sandbox");
    }

    async fn step_started(&self, _: Uuid, _: BuildStep) -> BuildResult<()> {
        panic!("resume must use the existing publish step");
    }

    async fn write(&self, chunk: BuildLogChunk) -> BuildResult<()> {
        if chunk.stream == BuildStream::System {
            sleep(Duration::from_secs(3)).await;
        }
        self.0.write(chunk).await
    }
}
