//! First-run and token-free resume entry points for sandbox execution.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use mkc_build_interface::error::{Error, Result};
use mkc_build_interface::log::BuildLogSink;
use mkc_build_interface::outcome::BuildOutcome;
use mkc_build_interface::request::{BuildRequest, BuildResumeRequest};
use mkc_build_interface::runner::{BuildRunControl, BuildRunResult, BuildRunner, DetachableBuild};
use sandbox_interface::{ProviderRef, SandboxFiles, SandboxLifecycle, SandboxProcesses};
use tokio::runtime::Handle;
use tokio::time::Instant;

use crate::cleanup::Cleanup;
use crate::clock::BuildClock;
use crate::command::OUTPUT_LIMIT;
use crate::failure::Failure;
use crate::process::remaining;
use crate::publish_poll::{PublishPoll, deadline};
use crate::publish_run::PublishRun;
use crate::supervisor::Supervisor;

/// The sandbox capabilities that a build attempt uses, usually one shared backend.
#[derive(Clone)]
pub struct BuildSandboxCapabilities {
    /// Create, ambiguous-create recovery and destruction.
    pub lifecycle: Arc<dyn SandboxLifecycle>,
    /// Credential and supervisor writes and publish output reads.
    pub files: Arc<dyn SandboxFiles>,
    /// Streaming build commands and the short publish launcher.
    pub processes: Arc<dyn SandboxProcesses>,
}

/// Runs builds against the caller's preconfigured build profile and backend.
pub struct SandboxBuildRunner {
    pub(crate) sandbox: BuildSandboxCapabilities,
    pub(crate) clock: Arc<dyn BuildClock>,
    pub(crate) deployment_id: String,
    /// Byte cap of each process stream; `new` sets the 64 MiB cap of the spec.
    pub(crate) output_limit: usize,
}

impl SandboxBuildRunner {
    /// Compose the runner; the caller configures the backend's build profile.
    pub fn new(
        sandbox: BuildSandboxCapabilities,
        clock: Arc<dyn BuildClock>,
        deployment_id: String,
    ) -> Result<Self> {
        if !(1..=63).contains(&deployment_id.len())
            || !deployment_id
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
        {
            return Err(Error::internal(Failure::Deployment));
        }
        Ok(Self {
            sandbox,
            clock,
            deployment_id,
            output_limit: OUTPUT_LIMIT,
        })
    }
}

impl BuildRunner for SandboxBuildRunner {
    fn run(
        &self,
        request: BuildRequest,
        sink: Arc<dyn BuildLogSink>,
    ) -> Pin<Box<dyn Future<Output = BuildOutcome> + Send + '_>> {
        Box::pin(async move {
            match self.start(request, sink, None).await {
                BuildRunResult::Finished(outcome) => outcome,
                BuildRunResult::Detached => Failure::UnexpectedDetach.outcome(),
            }
        })
    }

    fn run_detachable(
        &self,
        request: BuildRequest,
        sink: Arc<dyn BuildLogSink>,
        control: Arc<dyn BuildRunControl>,
    ) -> DetachableBuild<'_> {
        Box::pin(async move { self.start(request, sink, Some(control.as_ref())).await })
    }

    fn resume(
        &self,
        request: BuildResumeRequest,
        sink: Arc<dyn BuildLogSink>,
        control: Option<Arc<dyn BuildRunControl>>,
    ) -> DetachableBuild<'_> {
        Box::pin(async move {
            let Ok(runtime) = Handle::try_current() else {
                return BuildRunResult::Finished(Failure::Runtime.outcome());
            };
            let provider = ProviderRef::new(request.sandbox_provider_ref);
            let mut cleanup =
                Cleanup::existing(self.sandbox.lifecycle.clone(), runtime, provider.clone());
            let budget = remaining(request.deadline_at, self.clock.now());
            let result = if budget.is_zero() {
                BuildRunResult::Finished(deadline())
            } else {
                PublishRun {
                    poll: PublishPoll {
                        supervisor: Supervisor {
                            operation: request.attempt_operation_id,
                            provider: &provider,
                            files: self.sandbox.files.as_ref(),
                        },
                        output_limit: self.output_limit,
                    },
                    sink,
                    control: control.as_deref(),
                    cutoff: Instant::now() + budget,
                    tokens: [""; 2],
                }
                .run(
                    None,
                    [request.stdout_offset, request.stderr_offset],
                    &mut cleanup,
                )
                .await
            };
            cleanup
                .finish(request.build_id, request.attempt_operation_id)
                .await;
            result
        })
    }
}

#[cfg(test)]
#[path = "_tests_/runner/mod.rs"]
mod runner_tests;
