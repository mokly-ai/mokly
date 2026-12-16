//! Choose the first compatible checkout CLI or use this binary.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::ServeSource;
use mokly_platform::processes::ProcessGroups;
use rustix::fs::{Access, access};
use tokio::io::AsyncReadExt;

use crate::connect::lines::Reporter;

use super::process::{ChildProcess, Diagnostics};

const PROBE_DEADLINE: Duration = Duration::from_secs(10);
const PROBE_OUTPUT_BYTES: u64 = 64 * 1024;

/// The CLI to start and the value to report when it becomes ready.
#[derive(Clone, Debug)]
pub struct SelectedCli {
    /// Path to the executable.
    pub executable: PathBuf,
    /// Checkout or bundled source of the CLI.
    pub source: ServeSource,
    /// Exact SemVer of the CLI.
    pub version: CliVersion,
}

/// Find and check an installed CLI within the work tree.
#[cfg_attr(test, unimock::unimock(api = CliProbeMock))]
#[async_trait]
pub trait CliProbe: Send + Sync {
    /// Return the first executable candidate, or none.
    fn candidate(&self, directory: &Path, root: &Path) -> Option<PathBuf>;
    /// Check both the version and serve help of the candidate.
    async fn compatible(
        &self,
        executable: &Path,
        directory: &Path,
        reporter: Arc<Reporter>,
    ) -> Option<CliVersion>;
}

/// Probe the installed executable in its own child tree.
pub struct SystemProbe {
    /// Process groups used for both probes.
    pub groups: Arc<dyn ProcessGroups>,
}

#[async_trait]
impl CliProbe for SystemProbe {
    fn candidate(&self, directory: &Path, root: &Path) -> Option<PathBuf> {
        directory
            .ancestors()
            .take_while(|path| path.starts_with(root))
            .map(|path| path.join("node_modules/.bin/mokly"))
            .find(|path| path.is_file() && access(path, Access::EXEC_OK).is_ok())
    }

    async fn compatible(
        &self,
        executable: &Path,
        directory: &Path,
        reporter: Arc<Reporter>,
    ) -> Option<CliVersion> {
        let version = self
            .output(executable, directory, &["--version"], reporter.clone())
            .await?;
        let version = version
            .strip_suffix("\r\n")
            .or_else(|| version.strip_suffix('\n'))
            .unwrap_or(&version);
        let version = CliVersion::new(version).ok()?;
        let help = self
            .output(executable, directory, &["serve", "--help"], reporter)
            .await?;
        help.lines().any(host_origin_option).then_some(version)
    }
}

impl SystemProbe {
    async fn output(
        &self,
        executable: &Path,
        directory: &Path,
        args: &[&str],
        reporter: Arc<Reporter>,
    ) -> Option<String> {
        tokio::time::timeout(PROBE_DEADLINE, async {
            let mut command = Command::new(executable);
            command.current_dir(directory).args(args);
            let (mut running, stdout) = ChildProcess::start(
                self.groups.clone(),
                command,
                Stdio::null(),
                Diagnostics::Discard,
                reporter,
            )
            .ok()?;
            let mut bytes = Vec::new();
            stdout
                .take(PROBE_OUTPUT_BYTES + 1)
                .read_to_end(&mut bytes)
                .await
                .ok()?;
            if bytes.len() as u64 > PROBE_OUTPUT_BYTES || !running.wait().await.status?.success() {
                return None;
            }
            String::from_utf8(bytes).ok()
        })
        .await
        .ok()
        .flatten()
    }
}

fn host_origin_option(line: &str) -> bool {
    let mut words = line.split_whitespace();
    match words.next() {
        Some("--host-origin") => true,
        Some(short) if short.starts_with('-') && short.ends_with(',') => {
            words.next() == Some("--host-origin")
        }
        _ => false,
    }
}

pub(super) async fn select(
    probe: &dyn CliProbe,
    bundled: &SelectedCli,
    directory: &Path,
    root: &Path,
    reporter: Arc<Reporter>,
) -> SelectedCli {
    if let Some(executable) = probe.candidate(directory, root)
        && let Some(version) = probe.compatible(&executable, directory, reporter).await
    {
        SelectedCli {
            executable,
            source: ServeSource::Checkout,
            version,
        }
    } else {
        bundled.clone()
    }
}
