//! Own a child and its process tree from spawn through the final signal.

use std::io;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{ChildStderr, ChildStdout};
use tokio_util::task::AbortOnDropHandle;

use crate::connect::lines::Output;
use crate::redaction::Redactor;

use super::launch::LaunchError;

const STDERR_LINE_BYTES: usize = 64 * 1024;
/// Reserve room for a percent-encoded link token past the output limit.
const STDERR_CAPTURE_BYTES: usize = STDERR_LINE_BYTES + 3 * 512;

pub(super) struct ChildProcess {
    owner: OwnedTree,
    exit: Option<AbortOnDropHandle<io::Result<ExitStatus>>>,
    stderr: Option<AbortOnDropHandle<()>>,
}

struct OwnedTree {
    groups: Arc<dyn ProcessGroups>,
    tree: Arc<ProcessTree>,
    killed: bool,
}

enum Diagnostics {
    Discard,
    Redact {
        output: Arc<dyn Output>,
        redactor: Redactor,
    },
}

impl ChildProcess {
    /// Start a CLI probe with discarded stderr.
    pub(super) fn start(
        groups: Arc<dyn ProcessGroups>,
        command: Command,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        Self::start_with_diagnostics(groups, command, Diagnostics::Discard)
    }

    /// Start serve with an owned redactor for its stderr.
    pub(super) fn start_reporting(
        groups: Arc<dyn ProcessGroups>,
        command: Command,
        output: Arc<dyn Output>,
        redactor: &Redactor,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        Self::start_with_diagnostics(
            groups,
            command,
            Diagnostics::Redact {
                output,
                redactor: redactor.clone(),
            },
        )
    }

    fn start_with_diagnostics(
        groups: Arc<dyn ProcessGroups>,
        mut command: Command,
        diagnostics: Diagnostics,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        command
            .env_remove("MOKLY_CONNECT_CODE")
            .env_remove("MOKLY_ENDPOINT")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(match &diagnostics {
                Diagnostics::Discard => Stdio::null(),
                Diagnostics::Redact { .. } => Stdio::piped(),
            });
        if groups.configure(&mut command).is_err() {
            return Err(LaunchError::Start);
        }
        let Ok(mut child) = command.spawn() else {
            return Err(LaunchError::Start);
        };
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        let tree = match groups.attach(child) {
            Ok(tree) => tree,
            Err(failure) => {
                let mut unattached = failure.stop(groups.as_ref());
                if unattached.stopped.is_err() {
                    let _ = unattached.child.kill();
                }
                let _ = unattached.child.wait();
                return Err(LaunchError::Start);
            }
        };
        let owner = OwnedTree {
            groups,
            tree: Arc::new(tree),
            killed: false,
        };
        let Some(stdout) = stdout.and_then(|stdout| ChildStdout::from_std(stdout).ok()) else {
            return Err(LaunchError::Start);
        };
        let stderr = match diagnostics {
            Diagnostics::Discard => None,
            Diagnostics::Redact { output, redactor } => {
                let Some(stderr) = stderr.and_then(|pipe| ChildStderr::from_std(pipe).ok()) else {
                    return Err(LaunchError::Start);
                };
                Some(AbortOnDropHandle::new(tokio::spawn(read_diagnostics(
                    stderr, output, redactor,
                ))))
            }
        };
        let waiting = owner.tree.clone();
        let exit = AbortOnDropHandle::new(tokio::task::spawn_blocking(move || waiting.wait()));
        Ok((
            Self {
                owner,
                exit: Some(exit),
                stderr,
            },
            stdout,
        ))
    }

    pub(super) async fn wait(&mut self) -> Option<ExitStatus> {
        let status = match &mut self.exit {
            Some(exit) => exit.await.ok().and_then(Result::ok),
            None => None,
        };
        self.exit = None;
        self.drain_diagnostics().await;
        status
    }

    /// Finish reading after exit or forced termination of the child tree.
    pub(super) async fn drain_diagnostics(&mut self) {
        if let Some(stderr) = &mut self.stderr {
            self.owner.kill();
            let _ = stderr.await;
            self.stderr = None;
        }
    }

    pub(super) fn terminate(&self) {
        if self.owner.tree.terminate().is_err() {
            tracing::warn!("could not terminate the Connect child tree");
        }
    }
}

impl OwnedTree {
    fn kill(&mut self) {
        if !self.killed && self.tree.kill().is_err() {
            tracing::warn!("could not kill the Connect child tree with its process guard");
            let _ = self.tree.kill_unattached(self.groups.as_ref());
            let _ = self.tree.kill_root();
        }
        self.killed = true;
    }
}

impl Drop for OwnedTree {
    fn drop(&mut self) {
        self.kill();
    }
}

async fn read_diagnostics(stderr: ChildStderr, output: Arc<dyn Output>, redactor: Redactor) {
    let mut reader = BufReader::new(stderr);
    let mut line = Vec::new();
    let mut overflow = false;
    loop {
        let Ok(input) = reader.fill_buf().await else {
            tracing::warn!("could not read the Connect child stderr pipe");
            return;
        };
        if input.is_empty() {
            break;
        }
        let newline = input.iter().position(|byte| *byte == b'\n');
        let count = newline.unwrap_or(input.len());
        let retained = count.min(STDERR_CAPTURE_BYTES - line.len());
        line.extend_from_slice(&input[..retained]);
        overflow |= retained < count;
        reader.consume(count + usize::from(newline.is_some()));
        if newline.is_some() {
            write_diagnostic(&line, overflow, output.as_ref(), &redactor);
            line.clear();
            overflow = false;
        }
    }
    if !line.is_empty() {
        write_diagnostic(&line, overflow, output.as_ref(), &redactor);
    }
}

/// Keep a complete line for redaction, including a token that crosses the output cut.
fn write_diagnostic(line: &[u8], overflow: bool, output: &dyn Output, redactor: &Redactor) {
    let text = if overflow {
        redactor.safe("Serve diagnostic exceeds the capture limit.")
    } else {
        let bytes = line.strip_suffix(b"\r").unwrap_or(line);
        redactor.safe(&String::from_utf8_lossy(bytes))
    };
    let end = text.floor_char_boundary(STDERR_LINE_BYTES);
    output.stderr(&format!("{}\n", &text[..end]));
}
