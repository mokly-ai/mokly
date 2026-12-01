//! Shared redaction, chunk staging and result capture for sandbox processes.

use std::mem;

use mkc_build_interface::cli_code::MoklyCliCode;
use mkc_build_interface::log::{BuildLogChunk, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use tokio::sync::mpsc::UnboundedSender;
use uuid::Uuid;

use crate::buffer::{CliError, OutputBuffer, OutputChunk};
use crate::command::Command;
use crate::failure::Failure;

/// Facts required by probes and step failure handling.
pub(crate) struct ProcessResult {
    pub(crate) exit_code: Option<i32>,
    /// Original stdout for probes. These bytes stay inside the runner.
    pub(crate) stdout: Vec<u8>,
    pub(crate) cli_error: Option<MoklyCliCode>,
}

pub(crate) struct ProcessLog<'a> {
    operation: Uuid,
    tokens: [&'a str; 2],
    sender: &'a UnboundedSender<BuildLogChunk>,
    step: BuildStep,
    buffers: [OutputBuffer; 2],
    file_offsets: Option<[u64; 2]>,
    capture_stdout: bool,
    stdout: Vec<u8>,
    cli: CliError,
}

impl<'a> ProcessLog<'a> {
    pub(crate) fn new(
        request: &'a BuildRequest,
        sender: &'a UnboundedSender<BuildLogChunk>,
        step: BuildStep,
        command: &Command,
    ) -> Self {
        Self::with_output(
            request.attempt_operation_id,
            tokens(request),
            sender,
            step,
            None,
            command.capture_stdout,
        )
    }

    pub(crate) fn publish(
        operation: Uuid,
        tokens: [&'a str; 2],
        sender: &'a UnboundedSender<BuildLogChunk>,
        offsets: [u64; 2],
    ) -> Self {
        Self::with_output(
            operation,
            tokens,
            sender,
            BuildStep::Publish,
            Some(offsets),
            false,
        )
    }

    fn with_output(
        operation: Uuid,
        tokens: [&'a str; 2],
        sender: &'a UnboundedSender<BuildLogChunk>,
        step: BuildStep,
        file_offsets: Option<[u64; 2]>,
        capture_stdout: bool,
    ) -> Self {
        Self {
            operation,
            tokens,
            sender,
            step,
            buffers: [OutputBuffer::new(tokens), OutputBuffer::new(tokens)],
            file_offsets,
            capture_stdout,
            stdout: Vec::new(),
            cli: CliError::default(),
        }
    }

    pub(crate) fn push(&mut self, index: usize, bytes: &[u8]) -> Result<(), BuildOutcome> {
        if index == 1 {
            self.cli.push(bytes);
        } else if self.capture_stdout {
            self.stdout.extend_from_slice(bytes);
        }
        self.buffers[index].push(bytes, false);
        self.cut(index, false, false)
    }

    pub(crate) fn tick(&mut self) -> Result<(), BuildOutcome> {
        for index in 0..self.buffers.len() {
            self.cut(index, true, false)?;
        }
        Ok(())
    }

    pub(crate) fn finish(&mut self, exit_code: Option<i32>) -> Result<ProcessResult, BuildOutcome> {
        for index in 0..self.buffers.len() {
            self.buffers[index].push(&[], true);
            self.cut(index, false, true)?;
        }
        self.cli.finish_line();
        Ok(ProcessResult {
            exit_code,
            stdout: mem::take(&mut self.stdout),
            cli_error: self.cli.last,
        })
    }

    pub(crate) fn truncate(&mut self) -> Result<(), BuildOutcome> {
        for index in 0..self.buffers.len() {
            self.buffers[index].truncate();
            self.cut(index, false, true)?;
        }
        Ok(())
    }

    pub(crate) fn system(&self, line: &str) -> Result<(), BuildOutcome> {
        for chunk in system_chunks(self.operation, self.step, self.tokens, line) {
            self.send(chunk)?;
        }
        Ok(())
    }

    pub(crate) fn exit_line(&self, code: Option<i32>) -> Result<(), BuildOutcome> {
        match code {
            Some(code) => self.system(&format!("exit {code}\n")),
            None => self.system("exit unknown\n"),
        }
    }

    fn cut(&mut self, index: usize, timer: bool, finished: bool) -> Result<(), BuildOutcome> {
        let stream = [BuildStream::Stdout, BuildStream::Stderr][index];
        for OutputChunk { bytes, raw_bytes } in self.buffers[index].cut(timer, finished) {
            let range = self.file_offsets.as_mut().map(|offsets| {
                let start = offsets[index];
                offsets[index] += raw_bytes as u64;
                start..offsets[index]
            });
            self.send(BuildLogChunk {
                attempt_operation_id: self.operation,
                step: self.step,
                stream,
                file_offsets: range,
                bytes,
            })?;
        }
        Ok(())
    }

    fn send(&self, chunk: BuildLogChunk) -> Result<(), BuildOutcome> {
        if self.sender.send(chunk).is_err() {
            return Err(Failure::Sink.outcome());
        }
        Ok(())
    }
}

pub(crate) fn system_chunks(
    operation: Uuid,
    step: BuildStep,
    tokens: [&str; 2],
    line: &str,
) -> impl Iterator<Item = BuildLogChunk> {
    let mut buffer = OutputBuffer::new(tokens);
    buffer.push(line.as_bytes(), true);
    buffer
        .cut(false, true)
        .into_iter()
        .map(move |chunk| BuildLogChunk {
            attempt_operation_id: operation,
            step,
            stream: BuildStream::System,
            file_offsets: None,
            bytes: chunk.bytes,
        })
}

pub(crate) fn tokens(request: &BuildRequest) -> [&str; 2] {
    [
        request.upload_token.expose(),
        request.installation_token.expose(),
    ]
}
