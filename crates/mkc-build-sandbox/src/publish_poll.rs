//! Bounded publish file polling, heartbeat monitoring and terminal draining.

use std::pin::pin;
use std::time::Duration;

use futures_util::StreamExt;
use futures_util::stream::FuturesUnordered;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use sandbox_interface::{BackendFileContent, Error, SandboxProcesses};
use tokio::time::{
    Instant, Interval, MissedTickBehavior, interval_at, sleep_until, timeout, timeout_at,
};

use crate::command::Command;
use crate::failure::Failure;
use crate::process_log::{ProcessLog, ProcessResult};
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES, Supervisor};

const POLL_INTERVAL: Duration = Duration::from_secs(1);
const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(60);
pub(crate) const READ_BYTES: usize = 1024 * 1024;

pub(crate) struct PublishPoll<'a> {
    pub(crate) supervisor: Supervisor<'a>,
    pub(crate) output_limit: usize,
}

enum ReadProgress {
    Retry,
    CaughtUp,
    More,
}

impl PublishPoll<'_> {
    pub(crate) async fn run(
        &self,
        processes: &dyn SandboxProcesses,
        command: &Command,
        mut log: ProcessLog<'_>,
        cutoff: Instant,
    ) -> Result<ProcessResult, BuildOutcome> {
        let execute = async {
            if let Err(failure) = self.supervisor.write_script().await {
                return Err(failure.outcome());
            }
            let budget = cutoff.saturating_duration_since(Instant::now());
            if budget.is_zero() {
                return Err(deadline());
            }
            if let Err(failure) = self.supervisor.launch(processes, command, budget).await {
                return Err(failure.outcome());
            }
            self.poll(&mut log).await
        };
        let outcome = match timeout_at(cutoff, execute).await {
            Ok(result) if Instant::now() < cutoff => result,
            _ => Err(deadline()),
        };
        let result = log.finish(outcome.as_ref().ok().copied().flatten())?;
        match outcome {
            Ok(code) => {
                log.exit_line(code)?;
                Ok(result)
            }
            Err(outcome) => {
                if matches!(outcome, BuildOutcome::TimedOut { .. }) {
                    log.system("stopped at the time limit\n")?;
                }
                Err(outcome)
            }
        }
    }

    async fn poll(&self, log: &mut ProcessLog<'_>) -> Result<Option<i32>, BuildOutcome> {
        let mut offsets = [0; 2];
        let mut exit = None;
        let mut status = pin!(self.wait_for_status());
        let mut tick = poll_interval(Instant::now() + POLL_INTERVAL);
        let mut reads = FuturesUnordered::new();
        for (index, offset) in offsets.into_iter().enumerate() {
            reads.push(self.read_output(index, offset, Instant::now()));
        }
        loop {
            tokio::select! {
                biased;
                result = &mut status, if exit.is_none() => {
                    exit = Some(result?);
                    reads.clear();
                    for (index, offset) in offsets.into_iter().enumerate() {
                        reads.push(self.read_output(index, offset, Instant::now()));
                    }
                },
                _ = tick.tick() => log.tick()?,
                Some((index, content)) = reads.next() => {
                    let progress = self.stage(log, index, &mut offsets[index], content)?;
                    let delay = match (exit, progress) {
                        (Some(code), ReadProgress::CaughtUp) => {
                            if reads.is_empty() {
                                return Ok(code);
                            }
                            continue;
                        }
                        (Some(_), ReadProgress::More) => Duration::ZERO,
                        _ => POLL_INTERVAL,
                    };
                    reads.push(self.read_output(index, offsets[index], Instant::now() + delay));
                }
            }
        }
    }

    async fn read_output(
        &self,
        index: usize,
        offset: u64,
        at: Instant,
    ) -> (usize, sandbox_interface::Result<BackendFileContent>) {
        if at > Instant::now() {
            sleep_until(at).await;
        }
        let remaining = self.output_limit.saturating_sub(offset as usize);
        let max_bytes = READ_BYTES.min(remaining.saturating_add(1));
        let content = self
            .supervisor
            .read(OUTPUT_FILES[index], offset, max_bytes)
            .await;
        (index, content)
    }

    fn stage(
        &self,
        log: &mut ProcessLog<'_>,
        index: usize,
        offset: &mut u64,
        content: sandbox_interface::Result<BackendFileContent>,
    ) -> Result<ReadProgress, BuildOutcome> {
        let content = match content {
            Ok(content) => content,
            Err(Error::FileTooLarge { limit }) if limit >= self.output_limit => {
                return Err(overflow());
            }
            Err(_) => return Ok(ReadProgress::Retry),
        };
        let end = *offset + content.bytes.len() as u64;
        let limit = self.output_limit as u64;
        if end > limit || content.total_size > limit {
            let len = content.bytes.len().min((limit - *offset) as usize);
            log.push(index, &content.bytes[..len])?;
            return Err(overflow());
        }
        if end > content.total_size || (end == *offset && end < content.total_size) {
            return Ok(ReadProgress::Retry);
        }
        log.push(index, &content.bytes)?;
        *offset = end;
        if end == content.total_size {
            Ok(ReadProgress::CaughtUp)
        } else {
            Ok(ReadProgress::More)
        }
    }

    async fn wait_for_status(&self) -> Result<Option<i32>, BuildOutcome> {
        tokio::select! {
            biased;
            exit = self.read_exit() => Ok(exit),
            () = self.stale_heartbeat() => Err(Failure::SupervisorHeartbeat.outcome()),
        }
    }

    async fn read_exit(&self) -> Option<i32> {
        let mut tick = poll_interval(Instant::now());
        loop {
            tick.tick().await;
            if let Some(value) = self.supervisor.record(EXIT_FILE).await {
                if value == "unknown" {
                    return None;
                }
                if let Ok(code) = value.parse() {
                    return Some(code);
                }
            }
        }
    }

    async fn stale_heartbeat(&self) {
        let mut tick = poll_interval(Instant::now());
        let mut latest = 0;
        while let Ok(newer) = timeout(HEARTBEAT_TIMEOUT, async {
            loop {
                tick.tick().await;
                if let Some(value) = self.supervisor.record(HEARTBEAT_FILE).await
                    && let Ok(counter) = value.parse::<u64>()
                    && counter > latest
                {
                    return counter;
                }
            }
        })
        .await
        {
            latest = newer;
        }
    }
}

fn poll_interval(start: Instant) -> Interval {
    let mut tick = interval_at(start, POLL_INTERVAL);
    tick.set_missed_tick_behavior(MissedTickBehavior::Skip);
    tick
}

fn deadline() -> BuildOutcome {
    BuildOutcome::TimedOut {
        step: BuildStep::Publish,
        budget: BuildBudget::Deadline,
    }
}

fn overflow() -> BuildOutcome {
    BuildOutcome::OutputOverflow {
        step: BuildStep::Publish,
    }
}
