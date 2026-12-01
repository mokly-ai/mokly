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
use crate::delivery::{Delivery, SinkTask};
use crate::failure::Failure;
use crate::process_log::{ProcessLog, ProcessResult};
use crate::publish_poll::{PublishPoll, deadline, finish_log};
use crate::session::require;

pub(crate) struct PublishLaunch<'a> {
    pub(crate) request: &'a BuildRequest,
    pub(crate) command: Command,
    pub(crate) processes: &'a dyn SandboxProcesses,
}

pub(crate) struct PublishRun<'a> {
    pub(crate) poll: PublishPoll<'a>,
    pub(crate) sink: Arc<dyn BuildLogSink>,
    pub(crate) control: Option<&'a dyn BuildRunControl>,
    pub(crate) cutoff: Instant,
    pub(crate) tokens: [&'a str; 2],
}

enum Progress {
    Poll {
        result: Result<ProcessResult, BuildOutcome>,
        can_detach: bool,
    },
    Delivery(Result<Delivery, Failure>),
}

impl PublishRun<'_> {
    pub(crate) async fn run(
        &self,
        mut launch: Option<PublishLaunch<'_>>,
        mut offsets: [u64; 2],
        cleanup: &mut Cleanup,
    ) -> BuildRunResult {
        let mut status = self.poll.supervisor.status(launch.is_none());
        let mut stop = pin!(self.detach_requested());
        while Instant::now() < self.cutoff {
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
                let started = if let Some(launch) = launch.take() {
                    tokio::select! {
                        result = self.launch(launch, &log) => result,
                        _ = writer.wait() => return BuildRunResult::Finished(Failure::Sink.outcome()),
                    }
                } else {
                    Ok(())
                };
                if let Err(outcome) = started {
                    Progress::Poll {
                        result: finish_log(log, Err(outcome)),
                        can_detach: false,
                    }
                } else {
                    tokio::select! {
                        biased;
                        () = &mut stop => return Self::detach(cleanup, Some(&mut writer)).await,
                        delivery = writer.wait() => Progress::Delivery(delivery),
                        result = self.poll.run(log, offsets, &mut status, self.cutoff) => Progress::Poll { result, can_detach: true },
                    }
                }
            };
            let (delivery, result) = match progress {
                Progress::Delivery(delivery) => (delivery, None),
                Progress::Poll { result, can_detach } => {
                    let delivery = tokio::select! {
                        biased;
                        () = &mut stop, if can_detach => return Self::detach(cleanup, Some(&mut writer)).await,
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
                        action = timeout_at(self.cutoff, self.conflict(stream, current_offset)) => {
                            match action {
                                Ok(action) => action,
                                Err(_) => return BuildRunResult::Finished(deadline()),
                            }
                        }
                    };
                    match action {
                        PublishConflictAction::ReadOn => offsets = committed,
                        PublishConflictAction::Detach => return Self::detach(cleanup, None).await,
                    }
                }
            }
        }
        BuildRunResult::Finished(deadline())
    }

    async fn launch(
        &self,
        launch: PublishLaunch<'_>,
        log: &ProcessLog<'_>,
    ) -> Result<(), BuildOutcome> {
        log.system(&launch.command.display())?;
        let launched = timeout_at(self.cutoff, async {
            let supervisor = &self.poll.supervisor;
            if let Err(failure) = supervisor.write_script().await {
                return Err(failure.outcome());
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
        match launched {
            Ok(result) if Instant::now() < self.cutoff => result,
            _ => Err(deadline()),
        }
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

    async fn detach(cleanup: &mut Cleanup, writer: Option<&mut SinkTask>) -> BuildRunResult {
        cleanup.keep();
        if let Some(writer) = writer {
            writer.stop();
            let _ = writer.wait().await;
        }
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
