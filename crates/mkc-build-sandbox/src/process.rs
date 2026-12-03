//! Deadline-bounded process dispatch with a separate sink delivery task.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use mkc_build_interface::log::BuildLogSink;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use sandbox_interface::{BackendStreamProcessRequest, ProviderRef, SandboxProcesses};
use tokio::time::{Instant, timeout_at};

use crate::clock::BuildClock;
use crate::command::Command;
use crate::delivery::{Delivery, SinkTask};
use crate::failure::Failure;
use crate::output::{OutputReader, StreamReader};
use crate::process_log::{ProcessLog, ProcessResult};

const SINK_DRAIN_GRACE: Duration = Duration::from_secs(1);

#[async_trait]
pub(crate) trait ProcessDriver: Send + Sync {
    async fn run(&self, step: BuildStep, command: Command) -> Result<ProcessResult, BuildOutcome>;
}

pub(crate) struct ProcessExecutor<'a> {
    pub(crate) request: &'a BuildRequest,
    pub(crate) processes: Arc<dyn SandboxProcesses>,
    pub(crate) clock: Arc<dyn BuildClock>,
    pub(crate) sink: Arc<dyn BuildLogSink>,
    pub(crate) provider: ProviderRef,
    /// Byte cap of each process stream.
    pub(crate) output_limit: usize,
}

#[async_trait]
impl ProcessDriver for ProcessExecutor<'_> {
    async fn run(&self, step: BuildStep, command: Command) -> Result<ProcessResult, BuildOutcome> {
        if command.contains_credential(self.request) {
            return Err(Failure::CredentialInArgument.outcome());
        }
        let deadline = remaining(self.request.deadline_at, self.clock.now());
        if deadline.is_zero() {
            return Err(BuildOutcome::TimedOut {
                step,
                budget: BuildBudget::Deadline,
            });
        }
        let idle = match step {
            BuildStep::Checkout => Duration::from_secs(120),
            BuildStep::Install => Duration::from_secs(300),
            BuildStep::Publish => deadline,
        }
        .min(deadline);
        let cutoff = Instant::now() + deadline;
        let (result, mut writer) = {
            let (sender, mut writer) = SinkTask::start(self.sink.clone(), [0; 2]);
            let log = ProcessLog::new(self.request, &sender, step, &command);
            log.system(&command.display())?;
            let dispatch = async {
                let request = BackendStreamProcessRequest {
                    sandbox_provider_ref: self.provider.clone(),
                    command: command.program.clone(),
                    args: command.args.clone(),
                    cwd: Some(command.cwd.clone()),
                    envs: command.environment(self.request),
                    stdout_limit: self.output_limit,
                    stderr_limit: self.output_limit,
                    deadline,
                    idle_timeout: idle,
                };
                let stream = match timeout_at(cutoff, self.processes.stream_process(request)).await
                {
                    Ok(Ok(stream)) => stream,
                    Ok(Err(_)) => return Err(Failure::Transport.outcome()),
                    Err(_) => {
                        return Err(BuildOutcome::TimedOut {
                            step,
                            budget: BuildBudget::Deadline,
                        });
                    }
                };
                let reader: &dyn OutputReader = &StreamReader {
                    step,
                    output_limit: self.output_limit,
                };
                reader.read(stream, log, cutoff, idle).await
            };
            let result = tokio::select! {
                result = dispatch => result,
                _ = writer.wait() => { return Err(Failure::Sink.outcome()); }
            };
            (result, writer)
        };
        match writer
            .finish(cutoff.max(Instant::now()) + SINK_DRAIN_GRACE)
            .await
        {
            Ok(Delivery::Drained) => result,
            Ok(Delivery::Conflict { .. }) => Err(Failure::Sink.outcome()),
            Err(failure) => Err(failure.outcome()),
        }
    }
}

pub(crate) fn remaining(deadline: DateTime<Utc>, now: DateTime<Utc>) -> Duration {
    deadline
        .signed_duration_since(now)
        .to_std()
        .unwrap_or_default()
        .min(Duration::from_secs(3600))
}
