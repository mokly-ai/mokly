//! Bounded direct-argv processes over the streaming process capability.

use std::collections::BTreeMap;
use std::time::Duration;

use futures_util::StreamExt;
use sandbox_interface::{
    BackendStreamProcessRequest, PROCESS_RUN_MAX_STREAM_BYTES, PROCESS_STREAM_MAX_DEADLINE,
    ProcessStreamEvent, ProcessStreamOutcome, ProviderRef, SandboxProcesses,
};
use tokio::time::{Instant, timeout_at};

use crate::lifecycle::gone;

/// Extra time after a process deadline for the provider to report the end.
const REPORT_GRACE: Duration = Duration::from_secs(30);

/// One process with a direct argument vector, never evaluated by a shell.
pub(crate) struct Command {
    pub(crate) program: String,
    pub(crate) args: Vec<String>,
    /// The absolute working folder.
    pub(crate) cwd: String,
    /// Variables that the process gets on top of the template's environment.
    pub(crate) envs: BTreeMap<String, String>,
    /// The process deadline, at most the stream maximum of the interface.
    pub(crate) time_limit: Duration,
    /// Keep the standard output for a probe; other output is dropped unread.
    pub(crate) capture_stdout: bool,
}

/// How one process ended.
pub(crate) enum Run {
    /// The process exited normally.
    Exited { code: i32, stdout: Vec<u8> },
    /// The time limit passed.
    TimedOut,
    /// The provider no longer has the sandbox.
    Gone,
    /// The provider failed, the stream broke or overflowed, or a signal ended the process.
    Failed,
}

impl Run {
    /// The exit code of a normal exit.
    pub(crate) fn exit_code(&self) -> Option<i32> {
        match self {
            Self::Exited { code, .. } => Some(*code),
            Self::TimedOut | Self::Gone | Self::Failed => None,
        }
    }
}

/// Run one process to its end, within its time limit and a short report grace.
pub(crate) async fn run(
    processes: &dyn SandboxProcesses,
    sandbox: &ProviderRef,
    command: Command,
) -> Run {
    let limit = command.time_limit.min(PROCESS_STREAM_MAX_DEADLINE);
    if limit.is_zero() {
        return Run::TimedOut;
    }
    let capture = command.capture_stdout;
    let request = BackendStreamProcessRequest {
        sandbox_provider_ref: sandbox.clone(),
        command: command.program,
        args: command.args,
        cwd: Some(command.cwd),
        envs: command.envs,
        stdout_limit: PROCESS_RUN_MAX_STREAM_BYTES,
        stderr_limit: PROCESS_RUN_MAX_STREAM_BYTES,
        deadline: limit,
        idle_timeout: limit,
    };
    let finished = async {
        let mut stream = match processes.stream_process(request).await {
            Ok(stream) => stream,
            Err(error) if gone(&error) => return Run::Gone,
            Err(_) => return Run::Failed,
        };
        let mut stdout = Vec::new();
        let mut exit = None;
        let mut outcome = None;
        while let Some(event) = stream.next().await {
            match event {
                ProcessStreamEvent::Stdout(bytes) if capture => stdout.extend_from_slice(&bytes),
                ProcessStreamEvent::Exited { exit_code, exited } => {
                    exit = exited.then_some(exit_code);
                }
                ProcessStreamEvent::Outcome(end) => {
                    outcome = Some(end);
                    break;
                }
                ProcessStreamEvent::Started { .. }
                | ProcessStreamEvent::Stdout(_)
                | ProcessStreamEvent::Stderr(_) => {}
            }
        }
        match (outcome, exit) {
            (Some(ProcessStreamOutcome::Completed), Some(code)) => Run::Exited { code, stdout },
            (
                Some(ProcessStreamOutcome::DeadlineExpired | ProcessStreamOutcome::IdleTimeout),
                _,
            ) => Run::TimedOut,
            _ => Run::Failed,
        }
    };
    timeout_at(Instant::now() + limit + REPORT_GRACE, finished)
        .await
        .unwrap_or(Run::TimedOut)
}
