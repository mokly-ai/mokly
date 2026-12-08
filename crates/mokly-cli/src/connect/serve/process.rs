//! Own a child and its process tree from spawn through the final signal.

use std::io;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{ChildStderr, ChildStdout};
use tokio_util::task::AbortOnDropHandle;

use crate::connect::lines::Reporter;
use crate::redaction::Message;

use super::launch::LaunchError;

/// A longer serve stderr line becomes one warning, so no line is cut.
const STDERR_LINE_BYTES: usize = 64 * 1024;

pub(super) struct ChildProcess {
    owner: OwnedTree,
    exit: Option<AbortOnDropHandle<io::Result<ExitStatus>>>,
    stderr: Option<AbortOnDropHandle<()>>,
}

struct OwnedTree {
    groups: Arc<dyn ProcessGroups>,
    tree: Arc<ProcessTree>,
    reporter: Arc<Reporter>,
    killed: bool,
}

/// The stderr modes available to Connect's children.
pub(super) enum Diagnostics {
    /// Discard a CLI probe's stderr.
    Discard,
    /// Forward serve's stderr through the command reporter.
    Redact,
}

impl ChildProcess {
    /// Start a child with explicit stderr routing and an owned process tree.
    pub(super) fn start(
        groups: Arc<dyn ProcessGroups>,
        mut command: Command,
        diagnostics: Diagnostics,
        reporter: Arc<Reporter>,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        command
            .env_remove("MOKLY_CONNECT_CODE")
            .env_remove("MOKLY_ENDPOINT")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(match diagnostics {
                Diagnostics::Discard => Stdio::null(),
                Diagnostics::Redact => Stdio::piped(),
            });
        if let Err(source) = groups.configure(&mut command) {
            return Err(LaunchError::Configure(source));
        }
        let mut child = match command.spawn() {
            Ok(child) => child,
            Err(source) => return Err(LaunchError::Spawn(source)),
        };
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        let tree = match groups.attach(child) {
            Ok(tree) => tree,
            Err(failure) => {
                let mut unattached = failure.stop(groups.as_ref());
                if let Err(source) = unattached.stopped {
                    reporter.child_end_failed(&source);
                    let _ = unattached.child.kill();
                }
                let _ = unattached.child.wait();
                return Err(LaunchError::Attach(unattached.source));
            }
        };
        let owner = OwnedTree {
            groups,
            tree: Arc::new(tree),
            reporter,
            killed: false,
        };
        let stdout = stdout
            .ok_or_else(|| LaunchError::Pipe(io::Error::other("child stdout pipe is missing")))?;
        let stdout = match ChildStdout::from_std(stdout) {
            Ok(stdout) => stdout,
            Err(source) => return Err(LaunchError::Pipe(source)),
        };
        let stderr = match diagnostics {
            Diagnostics::Discard => None,
            Diagnostics::Redact => {
                let stderr = stderr.ok_or_else(|| {
                    LaunchError::Pipe(io::Error::other("child stderr pipe is missing"))
                })?;
                let stderr = match ChildStderr::from_std(stderr) {
                    Ok(stderr) => stderr,
                    Err(source) => return Err(LaunchError::Pipe(source)),
                };
                Some(AbortOnDropHandle::new(tokio::spawn(read_diagnostics(
                    stderr,
                    owner.reporter.clone(),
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
        if let Err(source) = self.owner.tree.terminate() {
            self.owner.reporter.child_end_failed(&source);
        }
    }
}

impl OwnedTree {
    fn kill(&mut self) {
        if !self.killed
            && let Err(source) = self.tree.kill()
        {
            self.reporter.child_end_failed(&source);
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

async fn read_diagnostics(stderr: ChildStderr, reporter: Arc<Reporter>) {
    let mut reader = BufReader::new(stderr);
    let mut line = Vec::new();
    let mut overflow = false;
    loop {
        let input = match reader.fill_buf().await {
            Ok(input) => input,
            Err(source) => {
                reporter.warning(
                    &Message::new()
                        .fixed("Serve output could not be read: ")
                        .input(source)
                        .fixed("."),
                );
                return;
            }
        };
        if input.is_empty() {
            break;
        }
        let newline = input.iter().position(|byte| *byte == b'\n');
        let count = newline.unwrap_or(input.len());
        let retained = count.min(STDERR_LINE_BYTES - line.len());
        line.extend_from_slice(&input[..retained]);
        overflow |= retained < count;
        reader.consume(count + usize::from(newline.is_some()));
        if newline.is_some() {
            write_diagnostic(&line, overflow, reporter.as_ref());
            line.clear();
            overflow = false;
        }
    }
    if !line.is_empty() {
        write_diagnostic(&line, overflow, reporter.as_ref());
    }
}

/// Write a whole line through the redactor, or the warning for a longer line.
fn write_diagnostic(line: &[u8], overflow: bool, reporter: &Reporter) {
    if overflow {
        reporter.warning(&Message::from("A serve output line was too long to show."));
    } else {
        let bytes = line.strip_suffix(b"\r").unwrap_or(line);
        reporter.serve_stderr(&String::from_utf8_lossy(bytes));
    }
}
