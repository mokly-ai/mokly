//! Publish file offsets, terminal reads and failure outcomes at the runner boundary.

use std::future;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use chrono::TimeDelta;
use mkc_build_interface::error::Error as BuildError;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildLogSinkMock, BuildStream};
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use sandbox_interface::{BackendFileContent, Error};
use tokio::time::Instant;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures::{UPLOAD, now, request};
use super::publish_script::{PublishScript, content, missing};
use super::script::{Call, complete};
use super::support::{Harness, accept_sandbox};

#[tokio::test(start_paused = true)]
async fn offsets_cover_only_emitted_bytes_and_exit_drains_both_files() {
    let exit_at = Instant::now() + Duration::from_secs(2);
    let stdout = format!("ready\nghs_{}", "a".repeat(80));
    let final_stdout = format!("{stdout}.tail\nstdout tail\n");
    let stderr = b"stderr start\n";
    let final_stderr = b"stderr start\nstderr tail\n";
    let mut stderr_failed = false;
    let script = PublishScript::new(move |file, read| {
        let exited = Instant::now() >= exit_at;
        let bytes = match file {
            EXIT_FILE if !exited => return Err(missing()),
            EXIT_FILE => b"0\n".as_slice(),
            HEARTBEAT_FILE => b"1\n",
            _ if file == OUTPUT_FILES[0] && exited => {
                assert_eq!(read.offset, 90);
                final_stdout.as_bytes()
            }
            _ if file == OUTPUT_FILES[0] => stdout.as_bytes(),
            _ if !stderr_failed => {
                stderr_failed = true;
                return Err(Error::internal_message("transient file read failure"));
            }
            _ if exited => final_stderr,
            _ => stderr,
        };
        let mut data = content(read, bytes);
        if file == OUTPUT_FILES[1] && exited {
            data.bytes.truncate(5);
        }
        Ok(data)
    });
    let harness = Harness::new(request(), calls(script));
    assert!(matches!(harness.run().await, BuildOutcome::Completed));
    let chunks = harness.chunks.lock().unwrap();
    let ranges = |stream| {
        chunks
            .iter()
            .filter(|chunk| chunk.step == BuildStep::Publish && chunk.stream == stream)
            .map(|chunk| (chunk.file_offsets.clone(), chunk.bytes.as_slice()))
            .collect::<Vec<_>>()
    };
    assert_eq!(
        ranges(BuildStream::Stdout),
        [
            (Some(0..6), b"ready\n".as_slice()),
            (Some(6..108), b"[redacted]\nstdout tail\n".as_slice()),
        ]
    );
    assert_eq!(
        ranges(BuildStream::Stderr),
        [(Some(0..25), final_stderr.as_slice())]
    );
    let system = ranges(BuildStream::System);
    assert_eq!(system[2..], [
        (None, b"$ npm exec --yes --package=@mokly/mokly@latest -- mokly publish --config mokly.config.json --repository github.com/owner/repo --no-changes\n".as_slice()),
        (None, b"exit 0\n".as_slice()),
    ]);
}

#[tokio::test(start_paused = true)]
async fn a_new_heartbeat_extends_polling_but_an_unchanged_one_does_not() {
    for (exit_after, renew_after, completed) in [(59, 90, true), (61, 90, false), (90, 59, true)] {
        let mut first_heartbeat = None;
        let mut missed_read = false;
        let script = PublishScript::new(move |file, read| {
            let now = Instant::now();
            let bytes = match file {
                EXIT_FILE
                    if first_heartbeat
                        .is_some_and(|at| now >= at + Duration::from_secs(exit_after)) =>
                {
                    b"0\n".as_slice()
                }
                EXIT_FILE => return Err(missing()),
                HEARTBEAT_FILE if !missed_read => {
                    missed_read = true;
                    return Err(missing());
                }
                HEARTBEAT_FILE => {
                    let at = *first_heartbeat.get_or_insert(now);
                    if now >= at + Duration::from_secs(renew_after) {
                        b"2\n"
                    } else {
                        b"1\n"
                    }
                }
                _ => b"",
            };
            Ok(content(read, bytes))
        });
        let outcome = Harness::new(request(), calls(script)).run().await;
        match outcome {
            BuildOutcome::Completed => assert!(completed, "exit scheduled at second {exit_after}"),
            BuildOutcome::Infrastructure(error) => {
                assert!(!completed, "exit scheduled at second {exit_after}");
                assert!(format!("{error:?}").contains("publish supervisor heartbeat stopped"));
            }
            outcome => panic!("unexpected outcome {outcome:?}"),
        }
    }
}

#[tokio::test(start_paused = true)]
async fn fresh_heartbeats_do_not_extend_the_attempt_deadline() {
    let start = Instant::now();
    let mut heartbeat = 0;
    let script = PublishScript::new(move |file, read| match file {
        EXIT_FILE if start.elapsed() < Duration::from_secs(8) => Err(missing()),
        EXIT_FILE => Ok(content(read, b"0\n")),
        HEARTBEAT_FILE => {
            heartbeat += 1;
            Ok(content(read, format!("{heartbeat}\n").as_bytes()))
        }
        _ => Ok(content(read, b"work in progress\n")),
    });
    let mut request = request();
    request.deadline_at = now() + TimeDelta::seconds(4);
    let mut calls = calls(script);
    for call in &mut calls {
        call.budget = 4;
    }
    let harness = Harness::new(request, calls);
    assert!(matches!(
        harness.run().await,
        BuildOutcome::TimedOut {
            step: BuildStep::Publish,
            budget: BuildBudget::Deadline
        }
    ));
    assert!(harness.chunks.lock().unwrap().iter().any(|chunk| {
        chunk.step == BuildStep::Publish && chunk.bytes == b"stopped at the time limit\n"
    }));
}

#[tokio::test(start_paused = true)]
async fn a_publish_file_larger_than_64_mib_overflows_before_terminal_success() {
    for (file, provider_limit) in [(OUTPUT_FILES[0], false), (OUTPUT_FILES[1], true)] {
        let script = PublishScript::new(move |name, read| match name {
            EXIT_FILE => Ok(content(read, b"0\n")),
            HEARTBEAT_FILE => Ok(content(read, b"1\n")),
            _ if name == file && provider_limit => Err(Error::FileTooLarge {
                limit: 256 * 1024 * 1024,
            }),
            _ if name == file && read.offset == 0 => Ok(BackendFileContent {
                bytes: b"output\n".to_vec(),
                total_size: 64 * 1024 * 1024 + 1,
            }),
            _ if name == file => Ok(content(read, b"output\n")),
            _ => Ok(content(read, b"")),
        });
        assert!(
            matches!(
                Harness::new(request(), calls(script)).run().await,
                BuildOutcome::OutputOverflow {
                    step: BuildStep::Publish
                }
            ),
            "wrong outcome for {file}"
        );
    }
}

#[tokio::test(start_paused = true)]
async fn a_sink_rejection_of_final_publish_output_takes_precedence_over_exit_zero() {
    let sink: Arc<dyn BuildLogSink> = Arc::new(Unimock::new((
        accept_sandbox(),
        BuildLogSinkMock::step_started
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(|_, _, _| Ok(()))),
        BuildLogSinkMock::write
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, chunk| {
                if chunk.stream == BuildStream::Stdout && chunk.step == BuildStep::Publish {
                    Err(BuildError::internal_message(UPLOAD))
                } else {
                    Ok(())
                }
            })),
    )));
    let script = PublishScript::exited(Some(0), b"final output\n", b"");
    let harness = Harness::with_sink(request(), calls(script), Some(sink));
    let outcome = harness.run().await;
    assert!(
        matches!(outcome, BuildOutcome::Infrastructure(_)),
        "{outcome:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn a_stalled_sink_cannot_hold_a_finished_publish_open() {
    let sink = StallPublish(Arc::new(Unimock::new((
        accept_sandbox(),
        BuildLogSinkMock::step_started
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(|_, _, _| Ok(()))),
        BuildLogSinkMock::write
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, _| Ok(()))),
    ))));
    let script = PublishScript::exited(Some(0), b"final output\n", b"");
    let harness = Harness::with_sink(request(), calls(script), Some(Arc::new(sink)));
    match harness.run().await {
        BuildOutcome::Infrastructure(error) => {
            assert!(format!("{error:?}").contains("log sink exhausted its delivery budget"));
        }
        outcome => panic!("unexpected outcome {outcome:?}"),
    }
}

struct StallPublish(Arc<dyn BuildLogSink>);

#[async_trait]
impl BuildLogSink for StallPublish {
    async fn sandbox_acquired(&self, op: Uuid, reference: &str) -> Result<(), BuildError> {
        self.0.sandbox_acquired(op, reference).await
    }

    async fn step_started(&self, op: Uuid, step: BuildStep) -> Result<(), BuildError> {
        self.0.step_started(op, step).await
    }

    async fn write(&self, chunk: BuildLogChunk) -> Result<(), BuildError> {
        if chunk.file_offsets.is_some() {
            return future::pending().await;
        }
        self.0.write(chunk).await
    }
}

fn calls(script: PublishScript) -> Vec<Call> {
    let mut calls = complete();
    let publish = calls.pop().unwrap().supervised_by(script);
    calls.push(publish);
    calls
}
