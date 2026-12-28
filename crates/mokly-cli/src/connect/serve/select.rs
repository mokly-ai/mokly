//! Choose the first compatible checkout CLI or use this binary.

use std::future::pending;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mokly_install_roots::configuration::configuration_directory;
use mokly_install_roots::folders::package_roots;
use mokly_link::wire::CliVersion;
use mokly_link::wire::status::ServeSource;
use mokly_platform::processes::ProcessGroups;
use rustix::fs::{Access, access};
use tokio::io::AsyncReadExt;

use crate::connect::checkout::Checkout;
use crate::connect::lines::Reporter;

use super::process::{ChildProcess, Diagnostics};

const PROBE_DEADLINE: Duration = Duration::from_secs(10);
const PROBE_OUTPUT_BYTES: u64 = 64 * 1024;
const INSTALL_CHECK: Duration = Duration::from_millis(250);
const CLI_PATH: &str = "node_modules/.bin/mokly";

/// The optional host-supplied path of the install completion marker.
pub const INSTALL_DONE_VARIABLE: &str = "MOKLY_SERVE_INSTALL_DONE";

/// The host variable that keeps Serve starting until the install selection ends.
pub const WAIT_FOR_INSTALL_VARIABLE: &str = "MOKLY_SERVE_WAIT_FOR_INSTALL";

/// The CLI to start and the value to report when it becomes ready.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SelectedCli {
    /// Path to the executable.
    pub executable: PathBuf,
    /// Checkout or bundled source of the CLI.
    pub source: ServeSource,
    /// Exact SemVer of the CLI.
    pub version: CliVersion,
}

/// The folders that can hold the checkout CLI, in search order: the configuration folder and
/// its ancestors up to the work tree root, then each configured package root. The install of a
/// cloud build and of a branch sandbox takes its folders from the same rule. A package root
/// outside the work tree is left out.
pub fn candidate_folders(
    checkout: &Checkout,
    package_root_folders: impl IntoIterator<Item = PathBuf>,
) -> Vec<PathBuf> {
    let configured = package_root_folders.into_iter().filter_map(|folder| {
        let folder = folder.strip_prefix(&checkout.root).ok()?;
        folder.to_str().map(str::to_owned)
    });
    package_roots(configuration_directory(&checkout.config_path), configured)
        .into_iter()
        .map(|folder| checkout.root.join(folder))
        .collect()
}

/// Find and check an installed CLI within the work tree.
#[cfg_attr(test, unimock::unimock(api = CliProbeMock))]
#[async_trait]
pub trait CliProbe: Send + Sync {
    /// Return the first executable candidate, or none.
    fn candidate(&self) -> Option<PathBuf>;
    /// Check both the version and serve help of the candidate.
    async fn compatible(
        &self,
        executable: &Path,
        directory: &Path,
        reporter: Arc<Reporter>,
    ) -> Option<CliVersion>;
    /// Wait for the install completion marker, or wait indefinitely when it is not configured.
    async fn install_finished(&self) {
        pending().await
    }
    /// Whether Serve readiness must wait for the selection after the install.
    fn wait_for_install(&self) -> bool {
        false
    }
}

/// Probe the installed executable in its own child tree.
pub struct SystemProbe {
    /// Process groups used for both probes.
    pub groups: Arc<dyn ProcessGroups>,
    /// Folders that can hold the checkout CLI, in search order.
    pub folders: Vec<PathBuf>,
    /// Absolute path of the optional install completion marker.
    pub install_done: Option<PathBuf>,
    /// Whether the host asks Serve readiness to wait for the install.
    pub wait_for_install: bool,
}

#[async_trait]
impl CliProbe for SystemProbe {
    fn candidate(&self) -> Option<PathBuf> {
        self.folders
            .iter()
            .map(|folder| folder.join(CLI_PATH))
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

    async fn install_finished(&self) {
        let Some(marker) = self.install_marker() else {
            return pending().await;
        };
        while !marker.is_file() {
            tokio::time::sleep(INSTALL_CHECK).await;
        }
    }

    fn wait_for_install(&self) -> bool {
        self.wait_for_install && self.install_marker().is_some()
    }
}

impl SystemProbe {
    fn install_marker(&self) -> Option<&Path> {
        self.install_done
            .as_deref()
            .filter(|path| path.is_absolute())
    }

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
            if bytes.len() as u64 > PROBE_OUTPUT_BYTES || !running.wait().await?.success() {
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
    reporter: Arc<Reporter>,
) -> SelectedCli {
    if let Some(executable) = probe.candidate()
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
