//! Coordinates supervised output, sink conflicts and explicit hand-off.

use std::future::pending;
use std::pin::pin;
use std::sync::Arc;

use mkc_build_interface::log::{BuildLogSink, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use mkc_build_interface::runner::{BuildRunControl, BuildRunResult, PublishConflictAction};
use sandbox_interface::SandboxProcesses;
use tokio::time::{Instant, timeout_at};

use crate::cleanup::Cleanup;
use crate::command::Command;
use crate::delivery::{Delivery, SINK_DRAIN_GRACE, SinkTask};
use crate::failure::Failure;
use crate::process_log::{ProcessLog, ProcessResult, system_chunks};
use crate::publish_poll::{PublishPoll, deadline, read_timeout};
use crate::publish_status::PROGRESS_TIMEOUT;
use crate::session::require;

pub(crate) struct PublishLaunch<'a> {
    pub(crate) request: &'a BuildRequest,
    pub(crate) command: Command,
    pub(crate) processes: &'a dyn SandboxProcesses,
    pub(crate) control: &'a dyn BuildRunControl,
    pub(crate) cleanup: &'a mut Cleanup,
}

pub(crate) struct PublishRun<'a> {
    pub(crate) poll: PublishPoll<'a>,
    pub(crate) sink: Arc<dyn BuildLogSink>,
    pub(crate) control: Option<&'a dyn BuildRunControl>,
    pub(crate) cutoff: Instant,
    pub(crate) tokens: [&'a str; 2],
}

enum Progress {
    Poll(Result<ProcessResult, BuildOutcome>),
    Delivery(Result<Delivery, Failure>),
}

impl PublishRun<'_> {
    pub(crate) async fn run(
        &self,
        launch: Option<PublishLaunch<'_>>,
        mut offsets: [u64; 2],
    ) -> BuildRunResult {
        let mut status = self.poll.supervisor.status(launch.is_none());
        let mut stop = pin!(self.detach_requested());
        if let Some(launch) = launch {
            if let Err(outcome) = self.launch(launch).await {
                return BuildRunResult::Finished(outcome);
            }
        } else if Instant::now() >= self.cutoff {
            let exit = tokio::select! {
                biased;
                () = &mut stop => return BuildRunResult::Detached,
                exit = timeout_at(Instant::now() + PROGRESS_TIMEOUT, self.poll.supervisor.exit_record()) => exit,
            };
            let Ok(Some(code)) = exit else {
                return BuildRunResult::Finished(deadline());
            };
            status.record_exit(code);
        }
        loop {
            let mut writer;
            let progress = {
                let (sender, task) = SinkTask::start(self.sink.clone(), offsets);
                writer = task;
                let log = ProcessLog::publish(
                    self.poll.supervisor.operation,
                    self.tokens,
                    &sender,
                    offsets,
                );
                tokio::select! {
                    biased;
                    () = &mut stop => return Self::detach(&mut writer).await,
                    delivery = writer.wait() => Progress::Delivery(delivery),
                    result = self.poll.run(log, offsets, &mut status, self.cutoff) => Progress::Poll(result),
                }
            };
            let (delivery, result) = match progress {
                Progress::Delivery(delivery) => (delivery, None),
                Progress::Poll(result) => {
                    let delivery = tokio::select! {
                        biased;
                        () = &mut stop => return Self::detach(&mut writer).await,
                        delivery = writer.finish(self.cutoff) => delivery,
                    };
                    (delivery, Some(result))
                }
            };
            match delivery {
                Ok(Delivery::Drained) => {
                    return finished(result.unwrap_or_else(|| Err(Failure::Sink.outcome())));
                }
                Err(failure) => return BuildRunResult::Finished(failure.outcome()),
                Ok(Delivery::Conflict {
                    stream,
                    current_offset,
                    offsets: committed,
                }) => {
                    let action = tokio::select! {
                        biased;
                        () = &mut stop => PublishConflictAction::Detach,
                        action = timeout_at(status.expiry(self.cutoff), self.conflict(stream, current_offset)) => {
                            match action {
                                Ok(action) => action,
                                Err(_) => return BuildRunResult::Finished(read_timeout(&status)),
                            }
                        }
                    };
                    match action {
                        PublishConflictAction::ReadOn => offsets = committed,
                        PublishConflictAction::Detach => return BuildRunResult::Detached,
                    }
                }
            }
        }
    }

    async fn launch(&self, launch: PublishLaunch<'_>) -> Result<(), BuildOutcome> {
        let launched = timeout_at(self.cutoff, async {
            self.write_system_line(&launch.command.display()).await?;
            let supervisor = &self.poll.supervisor;
            if let Err(failure) = supervisor.write_script().await {
                return Err(failure.outcome());
            }
            if Instant::now() >= self.cutoff {
                return Err(deadline());
            }
            launch.cleanup.keep();
            if launch.control.publish_launch_intended().await.is_err() {
                return Err(Failure::SupervisorIntent.outcome());
            }
            let budget = self.cutoff.saturating_duration_since(Instant::now());
            if budget.is_zero() {
                return Err(deadline());
            }
            match supervisor
                .launch(launch.processes, &launch.command, launch.request, budget)
                .await
            {
                Ok(()) => Ok(()),
                Err(failure) => Err(failure.outcome()),
            }
        })
        .await;
        let result = match launched {
            Ok(result) if Instant::now() < self.cutoff => result,
            _ => Err(deadline()),
        };
        if matches!(result, Err(BuildOutcome::TimedOut { .. })) {
            match timeout_at(
                Instant::now() + SINK_DRAIN_GRACE,
                self.write_system_line("stopped at the time limit\n"),
            )
            .await
            {
                Ok(delivered) => delivered?,
                Err(_) => return Err(Failure::SinkBackpressure.outcome()),
            }
        }
        result
    }

    async fn write_system_line(&self, line: &str) -> Result<(), BuildOutcome> {
        for chunk in system_chunks(
            self.poll.supervisor.operation,
            BuildStep::Publish,
            self.tokens,
            line,
        ) {
            if self.sink.write(chunk).await.is_err() {
                return Err(Failure::Sink.outcome());
            }
        }
        Ok(())
    }

    async fn detach_requested(&self) {
        match self.control {
            Some(control) => control.detach_requested().await,
            None => pending().await,
        }
    }

    async fn conflict(&self, stream: BuildStream, current_offset: u64) -> PublishConflictAction {
        match self.control {
            Some(control) => {
                control
                    .publish_offset_conflict(stream, current_offset)
                    .await
            }
            None => PublishConflictAction::ReadOn,
        }
    }

    async fn detach(writer: &mut SinkTask) -> BuildRunResult {
        writer.stop();
        let _ = writer.wait().await;
        BuildRunResult::Detached
    }
}

fn finished(result: Result<ProcessResult, BuildOutcome>) -> BuildRunResult {
    BuildRunResult::Finished(
        match result.and_then(|result| require(result, BuildStep::Publish)) {
            Ok(_) => BuildOutcome::Completed,
            Err(outcome) => outcome,
        },
    )
}
