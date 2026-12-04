//! Own a child and its process tree from spawn through the final signal.

use std::io;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::Arc;

use mokly_platform::processes::{ProcessGroup, ProcessGroups, ProcessTree};
use tokio::process::ChildStdout;
use tokio_util::task::AbortOnDropHandle;

use super::launch::LaunchError;

pub(super) struct ChildProcess {
    owner: OwnedTree,
    exit: AbortOnDropHandle<io::Result<ExitStatus>>,
}

struct OwnedTree {
    groups: Arc<dyn ProcessGroups>,
    tree: Arc<ProcessTree>,
}

impl ChildProcess {
    pub(super) fn start(
        groups: Arc<dyn ProcessGroups>,
        mut command: Command,
    ) -> Result<(Self, ChildStdout), LaunchError> {
        command
            .env_remove("MOKLY_CONNECT_CODE")
            .env_remove("MOKLY_ENDPOINT")
            .stdin(Stdio::null())
            .stdout(Stdio::piped());
        if groups.configure(&mut command).is_err() {
            return Err(LaunchError::Start);
        }
        let Ok(mut child) = command.spawn() else {
            return Err(LaunchError::Start);
        };
        let stdout = child.stdout.take();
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
        };
        let Some(stdout) = stdout.and_then(|stdout| ChildStdout::from_std(stdout).ok()) else {
            return Err(LaunchError::Start);
        };
        let waiting = owner.tree.clone();
        let exit = AbortOnDropHandle::new(tokio::task::spawn_blocking(move || waiting.wait()));
        Ok((Self { owner, exit }, stdout))
    }

    pub(super) async fn wait(&mut self) -> Option<ExitStatus> {
        (&mut self.exit).await.ok()?.ok()
    }

    pub(super) fn terminate(&self) {
        if self.owner.tree.terminate().is_err() {
            tracing::warn!("could not terminate the Connect child tree");
        }
    }
}

impl Drop for OwnedTree {
    fn drop(&mut self) {
        if self.tree.kill().is_err() {
            tracing::warn!("could not kill the Connect child tree with its process guard");
            let _ = self.tree.kill_unattached(self.groups.as_ref());
            let _ = self.tree.kill_root();
        }
    }
}
