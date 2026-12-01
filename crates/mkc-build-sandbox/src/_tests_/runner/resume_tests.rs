//! Resume output and outcome rules through the runner and its file capability.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::TimeDelta;
use futures_util::poll;
use mkc_build_interface::cli_code::MoklyCliCode;
use mkc_build_interface::log::BuildStream;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use mkc_build_interface::runner::{BuildRunResult, BuildRunner};
use tokio::sync::Notify;
use tokio::time::{Instant, advance};

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures::{INSTALLATION, now};
use super::publish_script::{PublishScript, content, missing};
use super::resume_support::{destroy, files, recording_sink, request, runner};

#[tokio::test(start_paused = true)]
async fn resume_drains_missed_output_after_exit_and_parses_already_logged_stderr() {
    let request = request(7, 30);
    let operation = request.attempt_operation_id;
    let id = request.build_id;
    let provider = request.sandbox_provider_ref.clone();
    let upload = format!("mkb_{}", "ab".repeat(32));
    let stdout = format!("logged\n{upload} {INSTALLATION}\n");
    let stderr = b"[mokly/git-uncommitted] dirty\nbetween workers\n";
    let reads = Arc::new(Mutex::new(Vec::new()));
    let offsets = reads.clone();
    let script = PublishScript::new(move |file, read| {
        let mut data = match file {
            EXIT_FILE => content(read, b"17\n"),
            HEARTBEAT_FILE => return Err(missing()),
            _ if file == OUTPUT_FILES[0] => content(read, stdout.as_bytes()),
            _ => {
                assert_eq!(file, OUTPUT_FILES[1]);
                offsets.lock().unwrap().push(read.offset);
                content(read, stderr)
            }
        };
        if file == OUTPUT_FILES[1] {
            data.bytes.truncate(11);
        }
        Ok(data)
    });
    let (sink, chunks) = recording_sink();
    let destroyed = Arc::new(Notify::new());
    let runner = runner((files(&request, script), destroy(destroyed.clone())));
    let result = runner.resume(request, sink, None).await;
    assert!(
        matches!(
            result,
            BuildRunResult::Finished(BuildOutcome::StepFailed {
                step: BuildStep::Publish,
                exit_code: Some(17),
                cli_error: Some(MoklyCliCode::GitUncommitted),
            })
        ),
        "{result:?}"
    );
    assert!(poll!(Box::pin(destroyed.notified()).as_mut()).is_pending());
    runner
        .destroy_retained_sandbox(id, operation, provider)
        .await;
    assert!(poll!(Box::pin(destroyed.notified()).as_mut()).is_ready());
    let reads = reads.lock().unwrap();
    assert_eq!(reads.first(), Some(&30));
    assert!(reads.contains(&0), "missing whole-stderr read: {reads:?}");
    let output = chunks.lock().unwrap();
    assert!(
        output.iter().all(
            |chunk| chunk.attempt_operation_id == operation && chunk.step == BuildStep::Publish
        )
    );
    let for_stream = |stream| {
        output
            .iter()
            .filter(|chunk| chunk.stream == stream)
            .map(|chunk| (chunk.file_offsets.clone(), chunk.bytes.as_slice()))
            .collect::<Vec<_>>()
    };
    assert_eq!(
        for_stream(BuildStream::Stdout),
        [(Some(7..109), b"[redacted] [redacted]\n".as_slice())]
    );
    assert_eq!(
        for_stream(BuildStream::Stderr),
        [(Some(30..46), b"between workers\n".as_slice())]
    );
    assert_eq!(
        for_stream(BuildStream::System),
        [(None, b"exit 17\n".as_slice())]
    );
}

#[tokio::test(start_paused = true)]
async fn a_late_first_heartbeat_does_not_extend_the_resume_window() {
    let request = request(0, 0);
    let start = Instant::now();
    let script = PublishScript::new(move |file, read| {
        let now = Instant::now();
        match file {
            EXIT_FILE if now >= start + Duration::from_secs(61) => Ok(content(read, b"0\n")),
            HEARTBEAT_FILE if now >= start + Duration::from_secs(30) => Ok(content(read, b"20\n")),
            EXIT_FILE | HEARTBEAT_FILE => Err(missing()),
            _ if file == OUTPUT_FILES[0] => Ok(content(read, b"work\n")),
            _ => Ok(content(read, b"")),
        }
    });
    let runner = runner(files(&request, script));
    let (sink, chunks) = recording_sink();
    let result = runner.resume(request, sink, None).await;
    let BuildRunResult::Finished(BuildOutcome::Infrastructure(error)) = result else {
        panic!("expected a stale heartbeat, got {result:?}");
    };
    assert!(matches!(
        error.source_ref().downcast_ref::<Failure>(),
        Some(Failure::SupervisorHeartbeat)
    ));
    let output = chunks.lock().unwrap();
    assert_eq!(output.len(), 1);
    assert_eq!(output[0].bytes, b"work\n");
}

#[tokio::test(start_paused = true)]
async fn resume_after_the_deadline_waits_only_the_remaining_grace_and_logs_timeout() {
    let mut request = request(0, 0);
    request.deadline_at = now() - TimeDelta::seconds(10);
    let late_record = Instant::now() + Duration::from_secs(25);
    let runner = runner(files(
        &request,
        PublishScript::new(move |file, read| {
            if file == EXIT_FILE && Instant::now() >= late_record {
                Ok(content(read, b"0\n"))
            } else {
                Err(missing())
            }
        }),
    ));
    let (sink, chunks) = recording_sink();
    let mut run = runner.resume(request, sink, None);
    assert!(poll!(&mut run).is_pending());
    advance(Duration::from_secs(19)).await;
    assert!(poll!(&mut run).is_pending());
    advance(Duration::from_secs(1)).await;
    let result = run.await;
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
    assert_eq!(output.len(), 1);
    assert_eq!(output[0].bytes, b"stopped at the time limit\n");
}

#[tokio::test(start_paused = true)]
async fn resume_after_the_grace_can_still_read_a_recorded_exit_and_whole_stderr() {
    let stderr = b"[mokly/git-uncommitted] dirty\n";
    let mut request = request(0, stderr.len() as u64);
    request.deadline_at = now() - TimeDelta::seconds(31);
    let runner = runner(files(
        &request,
        PublishScript::exited(Some(17), b"", stderr),
    ));
    let (sink, chunks) = recording_sink();
    let result = runner.resume(request, sink, None).await;
    let BuildRunResult::Finished(BuildOutcome::StepFailed {
        step,
        exit_code,
        cli_error,
    }) = result
    else {
        panic!("expected the recorded exit, got {result:?}");
    };
    assert_eq!(
        (step, exit_code, cli_error),
        (
            BuildStep::Publish,
            Some(17),
            Some(MoklyCliCode::GitUncommitted)
        )
    );
    let chunks = chunks.lock().unwrap();
    assert_eq!(chunks.len(), 1);
    assert_eq!(
        (chunks[0].stream, chunks[0].bytes.as_slice()),
        (BuildStream::System, b"exit 17\n".as_slice())
    );
}
