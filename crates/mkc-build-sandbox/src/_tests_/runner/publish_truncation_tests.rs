//! Forced publish ends keep safe output and discard incomplete credentials.

use chrono::TimeDelta;
use mkc_build_interface::log::{BuildLogChunk, BuildStream};
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use mkc_build_interface::runner::{BuildRunResult, BuildRunner};

use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures::{INSTALLATION, UPLOAD, now, request};
use super::publish_script::{PublishScript, content, missing};
use super::resume_support::{self, files_with_limit, recording_sink, runner};
use super::script::complete;
use super::support::Harness;

const SAFE: &str = "safe output\n";
const PREFIX_BYTES: usize = SAFE.len() + 15;

#[derive(Clone, Copy, Debug)]
enum Stop {
    Cap,
    Deadline,
}

impl Stop {
    fn limit(self) -> usize {
        match self {
            Self::Cap => PREFIX_BYTES,
            Self::Deadline => 64 * 1024 * 1024,
        }
    }

    fn script(self, token: &str) -> PublishScript {
        let mut stdout = format!("{SAFE}{token}");
        if matches!(self, Self::Deadline) {
            stdout.truncate(PREFIX_BYTES);
        }
        PublishScript::new(move |file, read| match file {
            EXIT_FILE => Err(missing()),
            HEARTBEAT_FILE => Ok(content(read, b"1\n")),
            _ if file == OUTPUT_FILES[0] => Ok(content(read, stdout.as_bytes())),
            _ => Ok(content(read, b"")),
        })
    }

    fn assert_outcome(self, outcome: BuildOutcome) {
        assert!(
            matches!(
                (self, &outcome),
                (
                    Self::Cap,
                    BuildOutcome::OutputOverflow {
                        step: BuildStep::Publish
                    }
                ) | (
                    Self::Deadline,
                    BuildOutcome::TimedOut {
                        step: BuildStep::Publish,
                        budget: BuildBudget::Deadline
                    }
                )
            ),
            "{self:?} produced {outcome:?}"
        );
    }
}

fn assert_safe_stdout(chunks: &[BuildLogChunk]) {
    let emitted: Vec<_> = chunks
        .iter()
        .filter(|chunk| chunk.step == BuildStep::Publish && chunk.stream == BuildStream::Stdout)
        .map(|chunk| (chunk.file_offsets.clone(), chunk.bytes.as_slice()))
        .collect();
    assert_eq!(emitted, [(Some(0..SAFE.len() as u64), SAFE.as_bytes())]);
}

#[tokio::test(start_paused = true)]
async fn first_publish_cap_and_deadline_keep_only_classified_output() {
    for stop in [Stop::Cap, Stop::Deadline] {
        for token in [UPLOAD, INSTALLATION] {
            let mut request = request();
            let mut calls = complete();
            let last = calls.pop().unwrap();
            calls.push(last.supervised_by(stop.script(token)));
            if matches!(stop, Stop::Deadline) {
                request.deadline_at = now() + TimeDelta::seconds(3);
                for call in &mut calls {
                    call.budget = 3;
                }
            }
            let harness = Harness::with_output_limit(request, calls, stop.limit());
            stop.assert_outcome(harness.run().await);
            assert_safe_stdout(&harness.chunks.lock().unwrap());
        }
    }
}

#[tokio::test(start_paused = true)]
async fn resumed_publish_cap_and_deadline_keep_only_classified_output() {
    for stop in [Stop::Cap, Stop::Deadline] {
        for token in [UPLOAD, INSTALLATION] {
            let mut request = resume_support::request(0, 0);
            if matches!(stop, Stop::Deadline) {
                request.deadline_at = now() + TimeDelta::seconds(3);
            }
            let mut runner = runner(files_with_limit(&request, stop.script(token), stop.limit()));
            runner.output_limit = stop.limit();
            let (sink, chunks) = recording_sink();
            let BuildRunResult::Finished(outcome) = runner.resume(request, sink, None).await else {
                panic!("expected publish to end at the limit");
            };
            stop.assert_outcome(outcome);
            assert_safe_stdout(&chunks.lock().unwrap());
        }
    }
}
