//! Bounded publish file polling, heartbeat monitoring and terminal draining.

use std::time::Duration;

use futures_util::StreamExt;
use futures_util::stream::FuturesUnordered;
use mkc_build_interface::cli_code::MoklyCliCode;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use sandbox_interface::{BackendFileContent, Error};
use tokio::time::{Instant, sleep_until, timeout_at};

use crate::buffer::CliError;
use crate::failure::Failure;
use crate::process_log::{ProcessLog, ProcessResult};
use crate::publish_status::{POLL_INTERVAL, PublishStatus, poll_interval};
use crate::supervisor::{OUTPUT_FILES, Supervisor};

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
        mut log: ProcessLog<'_>,
        offsets: [u64; 2],
        status: &mut PublishStatus<'_>,
        cutoff: Instant,
    ) -> Result<ProcessResult, BuildOutcome> {
        let result = async {
            if offsets
                .into_iter()
                .any(|offset| offset > self.output_limit as u64)
            {
                return Err(overflow());
            }
            let code = self.poll(&mut log, offsets, status, cutoff).await?;
            let cli = if code != Some(0) && offsets[1] > 0 {
                Some(self.scan_stderr(status, cutoff).await?)
            } else {
                None
            };
            Ok((code, cli))
        }
        .await;
        let (outcome, cli) = match result {
            Ok((code, cli)) => (Ok(code), cli),
            Err(outcome) => (Err(outcome), None),
        };
        let mut result = finish_log(log, outcome)?;
        if let Some(cli) = cli {
            result.cli_error = cli;
        }
        Ok(result)
    }

    async fn poll(
        &self,
        log: &mut ProcessLog<'_>,
        mut offsets: [u64; 2],
        status: &mut PublishStatus<'_>,
        cutoff: Instant,
    ) -> Result<Option<i32>, BuildOutcome> {
        let mut exit = status.exit();
        let mut tick = poll_interval(Instant::now() + POLL_INTERVAL);
        let mut reads = FuturesUnordered::new();
        for (index, offset) in offsets.into_iter().enumerate() {
            reads.push(self.read_output(index, offset, Instant::now()));
        }
        loop {
            let expiry = status.expiry(cutoff);
            tokio::select! {
                biased;
                result = status.wait(), if exit.is_none() => {
                    exit = Some(match result {
                        Ok(code) => code,
                        Err(failure) => return Err(failure.outcome()),
                    });
                    reads.clear();
                    for (index, offset) in offsets.into_iter().enumerate() {
                        reads.push(self.read_output(index, offset, Instant::now()));
                    }
                },
                () = sleep_until(expiry) => return Err(read_timeout(status)),
                _ = tick.tick() => log.tick()?,
                Some((index, content)) = reads.next() => {
                    let progress = self.stage(log, index, &mut offsets[index], content)?;
                    let delay = match (exit, progress) {
                        (Some(code), ReadProgress::CaughtUp) => {
                            status.read_progress();
                            if reads.is_empty() {
                                return Ok(code);
                            }
                            continue;
                        }
                        (Some(_), ReadProgress::More) => {
                            status.read_progress();
                            Duration::ZERO
                        }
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

    async fn scan_stderr(
        &self,
        status: &mut PublishStatus<'_>,
        cutoff: Instant,
    ) -> Result<Option<MoklyCliCode>, BuildOutcome> {
        let mut cli = CliError::default();
        let mut offset = 0;
        loop {
            let expiry = status.expiry(cutoff);
            if Instant::now() >= expiry {
                return Err(read_timeout(status));
            }
            let result = timeout_at(expiry, self.read_output(1, offset, Instant::now())).await;
            let (_, content) = match result {
                Ok(content) => content,
                Err(_) => return Err(read_timeout(status)),
            };
            match content {
                Ok(content) if content.total_size > self.output_limit as u64 => {
                    return Err(overflow());
                }
                Ok(content) => {
                    let end = offset + content.bytes.len() as u64;
                    if end <= content.total_size && (end > offset || end == content.total_size) {
                        cli.push(&content.bytes);
                        offset = end;
                        if end == content.total_size {
                            cli.finish_line();
                            return Ok(cli.last);
                        }
                        status.read_progress();
                        continue;
                    }
                }
                Err(Error::FileTooLarge { limit }) if limit >= self.output_limit => {
                    return Err(overflow());
                }
                Err(_) => {}
            }
            sleep_until((Instant::now() + POLL_INTERVAL).min(expiry)).await;
        }
    }
}

fn finish_log(
    mut log: ProcessLog<'_>,
    outcome: Result<Option<i32>, BuildOutcome>,
) -> Result<ProcessResult, BuildOutcome> {
    match outcome {
        Ok(code) => {
            let result = log.finish(code)?;
            log.exit_line(code)?;
            Ok(result)
        }
        Err(outcome) => {
            log.truncate()?;
            if matches!(outcome, BuildOutcome::TimedOut { .. }) {
                log.system("stopped at the time limit\n")?;
            }
            Err(outcome)
        }
    }
}

pub(crate) fn read_timeout(status: &PublishStatus<'_>) -> BuildOutcome {
    if status.exit().is_some() {
        Failure::SupervisorReadStalled.outcome()
    } else {
        deadline()
    }
}

pub(crate) fn deadline() -> BuildOutcome {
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
