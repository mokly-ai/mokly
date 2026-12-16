//! Own a child and its process tree from spawn through the final signal.

use std::io;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree};
use tokio::process::{ChildStderr, ChildStdout};
use tokio_util::task::AbortOnDropHandle;

use crate::connect::lines::Reporter;

use super::diagnostics::read_diagnostics;
use super::launch::LaunchError;

/// Own the process tree, exit status and diagnostic reader of a child.
pub(super) struct ChildProcess {
    owner: OwnedTree,
    exit: Option<AbortOnDropHandle<io::Result<ExitStatus>>>,
    status: Option<ExitStatus>,
    stderr: Option<AbortOnDropHandle<Option<String>>>,
}

/// The child's exit status and the last redacted error from its stderr.
pub(super) struct ChildExit {
    /// Operating system status, when the wait succeeded.
    pub(super) status: Option<ExitStatus>,
    /// Last error block relayed to stderr, if any.
    pub(super) error: Option<String>,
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
    /// Start a child with the caller's stdin, explicit stderr routing, and an owned process tree.
    pub(super) fn start(
        groups: Arc<dyn ProcessGroups>,
        mut command: Command,
        stdin: Stdio,
        diagnostics: Diagnostics,
        reporter: Arc<Reporter>,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        command
            .env_remove("MOKLY_CONNECT_CODE")
            .env_remove("MOKLY_ENDPOINT")
            .stdin(stdin)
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
                status: None,
                stderr,
            },
            stdout,
        ))
    }

    /// Wait for exit and drain stderr. Keep the status if this wait is cancelled.
    pub(super) async fn wait(&mut self) -> ChildExit {
        if let Some(exit) = &mut self.exit {
            self.status = exit.await.ok().and_then(Result::ok);
            self.exit = None;
        }
        let error = self.drain_diagnostics().await;
        ChildExit {
            status: self.status,
            error,
        }
    }

    /// Finish reading after exit or forced termination of the child tree.
    pub(super) async fn drain_diagnostics(&mut self) -> Option<String> {
        let stderr = self.stderr.as_mut()?;
        self.owner.kill();
        let error = stderr.await.ok().flatten();
        self.stderr = None;
        error
    }

    /// Send the graceful termination signal to the child tree.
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
