//! Prompt provider-stream draining with independent redacted chunk staging.

use std::time::Duration;

use async_trait::async_trait;
use futures_util::StreamExt;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use sandbox_interface::{ProcessEventStream, ProcessStreamEvent, ProcessStreamOutcome};
use tokio::time::{Instant, MissedTickBehavior, interval_at, sleep_until};

use crate::failure::Failure;
use crate::process_log::{ProcessLog, ProcessResult};

#[async_trait]
pub(crate) trait OutputReader: Send + Sync {
    async fn read(
        &self,
        stream: ProcessEventStream,
        log: ProcessLog<'_>,
        cutoff: Instant,
        idle: Duration,
    ) -> Result<ProcessResult, BuildOutcome>;
}

pub(crate) struct StreamReader {
    pub(crate) step: BuildStep,
    /// Byte cap of each stream; a stream past it ends the step.
    pub(crate) output_limit: usize,
}

#[async_trait]
impl OutputReader for StreamReader {
    async fn read(
        &self,
        mut stream: ProcessEventStream,
        mut log: ProcessLog<'_>,
        cutoff: Instant,
        idle: Duration,
    ) -> Result<ProcessResult, BuildOutcome> {
        let mut counts = [0usize; 2];
        let mut code = None;
        let mut terminal = None;
        let mut timer = interval_at(
            Instant::now() + Duration::from_secs(1),
            Duration::from_secs(1),
        );
        timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
        loop {
            let event = tokio::select! {
                event = stream.next() => event,
                _ = timer.tick() => {
                    log.tick()?;
                    continue;
                },
                _ = sleep_until(cutoff) => { terminal = Some(ProcessStreamOutcome::DeadlineExpired); break; },
            };
            let Some(event) = event else { break };
            if terminal.is_some() {
                terminal = Some(ProcessStreamOutcome::TransportFailure);
                break;
            }
            let (index, bytes) = match event {
                ProcessStreamEvent::Stdout(bytes) => (0, bytes),
                ProcessStreamEvent::Stderr(bytes) => (1, bytes),
                ProcessStreamEvent::Exited { exit_code, exited } => {
                    code = exited.then_some(exit_code);
                    continue;
                }
                ProcessStreamEvent::Outcome(outcome) => {
                    terminal = Some(outcome);
                    continue;
                }
                ProcessStreamEvent::Started { .. } => {
                    continue;
                }
            };
            let remaining = self.output_limit.saturating_sub(counts[index]);
            log.push(index, &bytes[..bytes.len().min(remaining)])?;
            counts[index] = counts[index].saturating_add(bytes.len());
            if counts[index] > self.output_limit {
                terminal = Some(if index == 0 {
                    ProcessStreamOutcome::StdoutOverflow
                } else {
                    ProcessStreamOutcome::StderrOverflow
                });
                break;
            }
        }
        if terminal != Some(ProcessStreamOutcome::Completed) {
            log.truncate()?;
        }
        match terminal {
            Some(ProcessStreamOutcome::Completed) => {
                let result = log.finish(code)?;
                log.exit_line(code)?;
                Ok(result)
            }
            Some(ProcessStreamOutcome::IdleTimeout) => {
                log.system(&format!("no output for {} minutes\n", idle.as_secs() / 60))?;
                Err(BuildOutcome::TimedOut {
                    step: self.step,
                    budget: BuildBudget::Idle,
                })
            }
            Some(ProcessStreamOutcome::DeadlineExpired) => {
                log.system("stopped at the time limit\n")?;
                Err(BuildOutcome::TimedOut {
                    step: self.step,
                    budget: BuildBudget::Deadline,
                })
            }
            Some(ProcessStreamOutcome::StdoutOverflow | ProcessStreamOutcome::StderrOverflow) => {
                Err(BuildOutcome::OutputOverflow { step: self.step })
            }
            Some(ProcessStreamOutcome::ConsumerBackpressure) => {
                Err(Failure::Backpressure.outcome())
            }
            Some(ProcessStreamOutcome::TransportFailure) | None => {
                Err(Failure::Transport.outcome())
            }
        }
    }
}
