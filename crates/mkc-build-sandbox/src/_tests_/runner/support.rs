//! Strict backend and sink expectations for a complete attempt.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::TimeDelta;
use futures_util::stream;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildLogSinkMock};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use mkc_build_interface::runner::BuildRunner;
use sandbox_interface::{
    Error as SandboxError, SandboxFilesMock, SandboxLifecycleMock, SandboxProcessesMock,
};
use unimock::{Clause, MockFn, Unimock, matching};

use crate::clock::{BuildClock, BuildClockMock};
use crate::runner::{BuildSandboxCapabilities, SandboxBuildRunner};

use super::fixtures::{
    INSTALLATION, UPLOAD, create, now, process_environment, provider, run_first, sandbox,
};
use super::publish_script;
use super::script::Call;

/// Serve every capability that the runner uses from one strict mock.
pub(super) fn capabilities(backend: Arc<Unimock>) -> BuildSandboxCapabilities {
    BuildSandboxCapabilities {
        lifecycle: backend.clone(),
        files: backend.clone(),
        processes: backend,
    }
}

pub(super) fn accept_sandbox() -> impl Clause {
    BuildLogSinkMock::sandbox_acquired
        .next_call(matching!(_, _))
        .returns(Ok(()))
}

pub(super) struct Harness {
    pub(super) request: BuildRequest,
    pub(super) backend: Arc<Unimock>,
    pub(super) sink: Arc<dyn BuildLogSink>,
    pub(super) clock: Arc<dyn BuildClock>,
    pub(super) chunks: Arc<Mutex<Vec<BuildLogChunk>>>,
    pub(super) steps: Arc<Mutex<Vec<BuildStep>>>,
    pub(super) destroys: Arc<AtomicUsize>,
    calls: Arc<Mutex<VecDeque<Call>>>,
    /// A stream cap for this harness only; `None` runs the runner that `new` builds.
    output_limit: Option<usize>,
}

/// The byte cap of each process stream that the build runner spec gives.
const SPEC_OUTPUT_LIMIT: usize = 64 * 1024 * 1024;

impl Harness {
    pub(super) fn new(request: BuildRequest, calls: Vec<Call>) -> Self {
        Self::with_sink(request, calls, None)
    }

    pub(super) fn with_sink(
        request: BuildRequest,
        calls: Vec<Call>,
        sink: Option<Arc<dyn BuildLogSink>>,
    ) -> Self {
        Self::with_cleanup(request, calls, sink, Some(false), None)
    }

    pub(super) fn with_destroy_failure(request: BuildRequest, calls: Vec<Call>) -> Self {
        Self::with_cleanup(request, calls, None, Some(true), None)
    }

    pub(super) fn with_detach(request: BuildRequest, calls: Vec<Call>) -> Self {
        Self::with_cleanup(request, calls, None, None, None)
    }

    /// A harness whose runner caps each stream at `output_limit` bytes, so a
    /// cap test need not push 64 MiB through redaction.
    pub(super) fn with_output_limit(
        request: BuildRequest,
        calls: Vec<Call>,
        output_limit: usize,
    ) -> Self {
        Self::with_cleanup(request, calls, None, Some(false), Some(output_limit))
    }

    fn with_cleanup(
        request: BuildRequest,
        calls: Vec<Call>,
        sink: Option<Arc<dyn BuildLogSink>>,
        destroy_fails: Option<bool>,
        output_limit: Option<usize>,
    ) -> Self {
        let expected_limit = output_limit.unwrap_or(SPEC_OUTPUT_LIMIT);
        let has_process = !calls.is_empty();
        let has_publish = calls.iter().any(|call| call.publish.is_some());
        let reads_publish = calls.iter().any(|call| {
            call.publish
                .as_ref()
                .is_some_and(|script| script.publishes_files)
        });
        let plans = Arc::new(Mutex::new(VecDeque::from(calls)));
        let script = plans.clone();
        let time = Arc::new(Mutex::new(now()));
        let stream_time = time.clone();
        let destroys = Arc::new(AtomicUsize::new(0));
        let destroy_count = destroys.clone();
        let budget = request
            .deadline_at
            .signed_duration_since(now())
            .num_seconds()
            .max(0) as u64;
        let expected_create = create(&request, (budget + 120).min(3600));
        let operation = request.attempt_operation_id;
        let common = (
            SandboxLifecycleMock::create_sandbox
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, actual| {
                    assert_eq!(actual, expected_create);
                    Ok(sandbox())
                })),
            SandboxFilesMock::write_file
                .next_call(matching!(_))
                .answers_arc(Arc::new(|_, actual| {
                    assert_eq!(actual.sandbox_provider_ref, provider());
                    assert_eq!(actual.root, "/home/user");
                    assert_eq!(actual.path, ".mokly-git-credentials");
                    assert_eq!(
                        actual.bytes,
                        format!("https://x-access-token:{INSTALLATION}@github.com\n").as_bytes()
                    );
                    assert!(!format!("{actual:?}").contains(INSTALLATION));
                    Ok(())
                })),
        );
        let destroy = destroy_fails.map(|fails| {
            SandboxLifecycleMock::destroy_sandbox
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, actual| {
                    assert_eq!(actual, provider());
                    destroy_count.fetch_add(1, Ordering::SeqCst);
                    if fails {
                        Err(SandboxError::internal_message(INSTALLATION))
                    } else {
                        Ok(())
                    }
                }))
        });
        let processes = SandboxProcessesMock::stream_process
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, actual| {
                let call = script
                    .lock()
                    .unwrap()
                    .pop_front()
                    .expect("unexpected process");
                assert!(call.publish.is_none(), "publish must use the launcher");
                assert_eq!(actual.sandbox_provider_ref, provider());
                assert_eq!(actual.command, call.program);
                assert_eq!(actual.args, call.args);
                assert_eq!(actual.cwd.as_deref(), Some(call.cwd.as_str()));
                assert_eq!(actual.envs, process_environment());
                assert_eq!(actual.stdout_limit, expected_limit);
                assert_eq!(actual.stderr_limit, expected_limit);
                assert_eq!(actual.deadline, Duration::from_secs(call.budget));
                let idle = match call.step {
                    BuildStep::Checkout => 120,
                    BuildStep::Install => 300,
                    BuildStep::Publish => call.budget,
                }
                .min(call.budget);
                assert_eq!(actual.idle_timeout, Duration::from_secs(idle));
                for token in [INSTALLATION, UPLOAD] {
                    assert!(!format!("{actual:?}").contains(token));
                    assert!(!actual.command.contains(token));
                    assert!(actual.args.iter().all(|arg| !arg.contains(token)));
                }
                *stream_time.lock().unwrap() += TimeDelta::seconds(call.advance);
                match call.error {
                    Some(error) => Err(error),
                    None => Ok(call
                        .stream
                        .unwrap_or_else(|| Box::pin(stream::iter(call.events)))),
                }
            }));
        let backend: Arc<Unimock> = if has_publish {
            let (script, launcher, reads) =
                publish_script::mocks(&request, plans.clone(), time.clone(), expected_limit);
            let publish = (common, processes, script, launcher);
            match (reads_publish, destroy) {
                (true, Some(destroy)) => Arc::new(Unimock::new((publish, reads, destroy))),
                (true, None) => Arc::new(Unimock::new((publish, reads))),
                (false, Some(destroy)) => Arc::new(Unimock::new((publish, destroy))),
                (false, None) => Arc::new(Unimock::new(publish)),
            }
        } else if let Some(destroy) = destroy {
            if has_process {
                Arc::new(Unimock::new((common, processes, destroy)))
            } else {
                Arc::new(Unimock::new((common, destroy)))
            }
        } else {
            Arc::new(Unimock::new(common))
        };
        let chunks = Arc::new(Mutex::new(Vec::new()));
        let output = chunks.clone();
        let steps = Arc::new(Mutex::new(Vec::new()));
        let progress = steps.clone();
        let before_steps = steps.clone();
        let sink: Arc<dyn BuildLogSink> = sink.unwrap_or_else(|| {
            Arc::new(Unimock::new((
                BuildLogSinkMock::sandbox_acquired
                    .next_call(matching!(_, _))
                    .answers_arc(Arc::new(move |_, attempt, reference| {
                        assert_eq!(attempt, operation);
                        assert_eq!(reference, provider().as_str());
                        assert!(before_steps.lock().unwrap().is_empty());
                        Ok(())
                    })),
                BuildLogSinkMock::step_started
                    .each_call(matching!(_, _))
                    .answers_arc(Arc::new(move |_, attempt, step| {
                        assert_eq!(attempt, operation);
                        progress.lock().unwrap().push(step);
                        Ok(())
                    })),
                BuildLogSinkMock::write
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, chunk| {
                        assert_eq!(chunk.attempt_operation_id, operation);
                        assert!(!chunk.bytes.is_empty());
                        assert!(chunk.bytes.len() <= 65536);
                        let text = String::from_utf8_lossy(&chunk.bytes);
                        for token in [INSTALLATION, UPLOAD] {
                            assert!(!text.contains(token));
                        }
                        output.lock().unwrap().push(chunk);
                        Ok(())
                    })),
            )))
        });
        let clock_time = time.clone();
        let clock: Arc<dyn BuildClock> = Arc::new(Unimock::new(
            BuildClockMock::now
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| *clock_time.lock().unwrap())),
        ));
        Self {
            request,
            backend,
            sink,
            clock,
            chunks,
            steps,
            destroys,
            calls: plans,
            output_limit,
        }
    }

    pub(super) async fn run(&self) -> BuildOutcome {
        let built = SandboxBuildRunner::new(
            capabilities(self.backend.clone()),
            self.clock.clone(),
            "test-builds".into(),
        )
        .unwrap();
        let runner: &dyn BuildRunner = &match self.output_limit {
            Some(output_limit) => SandboxBuildRunner {
                output_limit,
                ..built
            },
            None => built,
        };
        let outcome = run_first(runner, self.request.clone(), self.sink.clone()).await;
        assert!(
            self.calls.lock().unwrap().is_empty(),
            "some expected processes did not run"
        );
        assert_eq!(self.destroys.load(Ordering::SeqCst), 1);
        for token in [INSTALLATION, UPLOAD] {
            assert!(!format!("{outcome:?}").contains(token));
            assert!(!format!("{:?}", self.request).contains(token));
        }
        outcome
    }
}
