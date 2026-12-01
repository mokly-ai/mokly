//! Shared redaction, chunk staging and result capture for sandbox processes.

use std::ops::Range;

use mkc_build_interface::cli_code::MoklyCliCode;
use mkc_build_interface::log::{BuildLogChunk, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use tokio::sync::mpsc::UnboundedSender;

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
    request: &'a BuildRequest,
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
        let tokens = tokens(request);
        Self {
            request,
            sender,
            step,
            buffers: [OutputBuffer::new(tokens), OutputBuffer::new(tokens)],
            file_offsets: command.publish.then_some([0; 2]),
            capture_stdout: command.capture_stdout,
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
            stdout: std::mem::take(&mut self.stdout),
            cli_error: self.cli.last,
        })
    }

    pub(crate) fn system(&self, line: &str) -> Result<(), BuildOutcome> {
        let mut buffer = OutputBuffer::new(tokens(self.request));
        buffer.push(line.as_bytes(), true);
        for chunk in buffer.cut(false, true) {
            self.stage(BuildStream::System, chunk.bytes, None)?;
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
            self.stage(stream, bytes, range)?;
        }
        Ok(())
    }

    fn stage(
        &self,
        stream: BuildStream,
        bytes: Vec<u8>,
        file_offsets: Option<Range<u64>>,
    ) -> Result<(), BuildOutcome> {
        if self
            .sender
            .send(BuildLogChunk {
                attempt_operation_id: self.request.attempt_operation_id,
                step: self.step,
                stream,
                file_offsets,
                bytes,
            })
            .is_err()
        {
            return Err(Failure::Sink.outcome());
        }
        Ok(())
    }
}

fn tokens(request: &BuildRequest) -> [&str; 2] {
    [
        request.upload_token.expose(),
        request.installation_token.expose(),
    ]
}
