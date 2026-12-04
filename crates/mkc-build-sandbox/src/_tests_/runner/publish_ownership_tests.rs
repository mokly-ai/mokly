//! The publish command line and durable intent precede a cancellable launch.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use futures_util::{poll, stream};
use mkc_build_interface::error::Result;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::BuildStep;
use mkc_build_interface::runner::{BuildRunControl, BuildRunResult, BuildRunner};
use sandbox_interface::{
    BackendReadOnlyExecRequest, BackendRunProcessRequest, BackendStreamProcessRequest,
    ProcessEventStream, ProcessStreamEvent, ProcessStreamOutcome, ReadOnlyExecOutput,
    SandboxFilesMock, SandboxLifecycleMock, SandboxProcessOutput, SandboxProcesses,
};
use tokio::sync::Notify;
use tokio::task::yield_now;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::clock::BuildClockMock;
use crate::runner::{BuildSandboxCapabilities, SandboxBuildRunner};

use super::fixtures::{now, provider, request, sandbox};

#[derive(Default)]
struct Publish {
    intent: AtomicBool,
    writing_command: Notify,
    write_command: Notify,
    dispatched: Notify,
    acknowledge: Notify,
    log: Mutex<Vec<Vec<u8>>>,
}

#[async_trait]
impl BuildRunControl for Publish {
    async fn publish_launch_intended(&self) -> Result<()> {
        self.intent.store(true, Ordering::SeqCst);
        Ok(())
    }

    async fn detach_requested(&self) {}
}

#[async_trait]
impl BuildLogSink for Publish {
    async fn sandbox_acquired(&self, _: Uuid, _: &str) -> Result<()> {
        Ok(())
    }
    async fn step_started(&self, _: Uuid, _: BuildStep) -> Result<()> {
        Ok(())
    }

    async fn write(&self, chunk: BuildLogChunk) -> Result<()> {
        if chunk.step == BuildStep::Publish && chunk.stream == BuildStream::System {
            if chunk.bytes.starts_with(b"$ npm exec") {
                self.writing_command.notify_one();
                self.write_command.notified().await;
            }
            self.log.lock().unwrap().push(chunk.bytes);
        }
        Ok(())
    }
}

#[async_trait]
impl SandboxProcesses for Publish {
    async fn run_process(
        &self,
        call: BackendRunProcessRequest,
    ) -> sandbox_interface::Result<SandboxProcessOutput> {
        assert_eq!(call.command, "node");
        assert!(self.intent.load(Ordering::SeqCst));
        self.dispatched.notify_one();
        self.acknowledge.notified().await;
        Ok(SandboxProcessOutput {
            exited: true,
            exit_code: Some(0),
            ..Default::default()
        })
    }

    async fn stream_process(
        &self,
        call: BackendStreamProcessRequest,
    ) -> sandbox_interface::Result<ProcessEventStream> {
        Ok(Box::pin(stream::iter([
            ProcessStreamEvent::Exited {
                exit_code: i32::from(call.command == "test"),
                exited: true,
            },
            ProcessStreamEvent::Outcome(ProcessStreamOutcome::Completed),
        ])))
    }

    async fn read_only_exec(
        &self,
        _: BackendReadOnlyExecRequest,
    ) -> sandbox_interface::Result<ReadOnlyExecOutput> {
        panic!("expected a streamed probe or the launcher");
    }
}

#[tokio::test(start_paused = true)]
async fn early_detach_keeps_probe_and_launch_lines_and_a_dropped_launch_keeps_the_sandbox() {
    for acknowledge in [true, false] {
        let publish = Arc::new(Publish::default());
        let destroys = Arc::new(AtomicUsize::new(0));
        let count = destroys.clone();
        let runner = SandboxBuildRunner::new(
            BuildSandboxCapabilities {
                lifecycle: Arc::new(Unimock::new((
                    SandboxLifecycleMock::create_sandbox
                        .some_call(matching!(_))
                        .answers(&|_, _| Ok(sandbox())),
                    SandboxLifecycleMock::destroy_sandbox
                        .some_call(matching!(_))
                        .answers_arc(Arc::new(move |_, actual| {
                            assert_eq!(actual, provider());
                            count.fetch_add(1, Ordering::SeqCst);
                            Ok(())
                        })),
                ))),
                files: Arc::new(Unimock::new(
                    SandboxFilesMock::write_file
                        .each_call(matching!(_))
                        .answers(&|_, _| Ok(()))
                        .n_times(2),
                )),
                processes: publish.clone(),
            },
            Arc::new(Unimock::new(
                BuildClockMock::now.each_call(matching!()).returns(now()),
            )),
            "test-builds".into(),
        )
        .unwrap();
        let request = request();
        let (build, operation) = (request.build_id, request.attempt_operation_id);
        {
            let mut run = runner.run_detachable(request, publish.clone(), publish.clone());
            tokio::select! {
                () = publish.writing_command.notified() => {},
                result = &mut run => panic!("expected the publish command write, got {result:?}"),
            }
            assert!(poll!(Box::pin(publish.dispatched.notified()).as_mut()).is_pending());
            publish.write_command.notify_one();
            tokio::select! {
                () = publish.dispatched.notified() => {},
                result = &mut run => panic!("expected a pending launcher, got {result:?}"),
            }
            assert_eq!(*publish.log.lock().unwrap(), [
                b"$ test -x /workspace/repo/node_modules/.bin/mokly\n".to_vec(),
                b"exit 1\n".to_vec(),
                b"$ npm exec --yes --package=@mokly/mokly@latest -- mokly publish --config mokly.config.json --repository github.com/owner/repo --no-changes\n".to_vec(),
            ]);
            if acknowledge {
                publish.acknowledge.notify_one();
                assert!(matches!(run.await, BuildRunResult::Detached));
            }
        }
        yield_now().await;
        assert_eq!(destroys.load(Ordering::SeqCst), 0);
        runner
            .destroy_retained_sandbox(build, operation, provider().as_str().into())
            .await;
        assert_eq!(destroys.load(Ordering::SeqCst), 1);
    }
}
