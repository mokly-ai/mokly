//! Launch serve and consume its readiness report and exit.

use std::fmt::Display;
use std::io::{PipeReader, PipeWriter, pipe};
use std::net::SocketAddr;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use async_trait::async_trait;
use mokly_model::host_origin::HostOrigin;
use mokly_platform::error;
use mokly_platform::processes::ProcessGroups;
use thiserror::Error;
use tokio::io::{self, BufReader};
use tokio::process::ChildStdout;

use crate::connect::lines::Reporter;

use super::process::{ChildExit, ChildProcess, Diagnostics};
use super::report::{JsonReport, ReportOutcome};
use super::select::SelectedCli;

const STOP_LIMIT: Duration = Duration::from_secs(10);

/// A child could not start in an owned process tree.
#[derive(Debug, Error)]
pub enum LaunchError {
    /// The process group could not be configured.
    #[error("[mokly-cli/connect] could not configure child process group: {0}")]
    Configure(#[source] error::Error),
    /// The child could not be started.
    #[error("[mokly-cli/connect] could not start child: {0}")]
    Spawn(#[source] io::Error),
    /// The process tree could not be attached.
    #[error("[mokly-cli/connect] could not attach child process group: {0}")]
    Attach(#[source] error::Error),
    /// A child output pipe could not be opened.
    #[error("[mokly-cli/connect] could not open child output pipe: {0}")]
    Pipe(#[source] io::Error),
    /// The serve lifeline pipe could not be opened or shared.
    #[error("[mokly-cli/connect] could not open the serve lifeline: {0}")]
    Lifeline(#[source] io::Error),
}

impl LaunchError {
    pub(super) fn reason(&self) -> &dyn Display {
        match self {
            Self::Configure(source) | Self::Attach(source) => source,
            Self::Spawn(source) | Self::Pipe(source) | Self::Lifeline(source) => source,
        }
    }
}

/// Observable events from one serve process.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ServeEvent {
    /// Serve reports its loopback listening address.
    Ready(SocketAddr),
    /// The serve process exited.
    Exited {
        /// Whether the process returned status zero.
        success: bool,
        /// The last stderr error block when the report can attribute it to the exit.
        error: Option<String>,
    },
}

impl ServeEvent {
    fn exited(exit: ChildExit, report: ReportOutcome) -> Self {
        Self::Exited {
            success: exit.status.is_some_and(|status| status.success()),
            error: match report {
                ReportOutcome::Failed | ReportOutcome::NoState => exit.error,
                ReportOutcome::KnownState => None,
            },
        }
    }
}

/// An owned serve process. Dropping it must stop the process tree.
#[async_trait]
pub trait ServeProcess: Send {
    /// Wait for the next event while consuming serve's stdout.
    async fn event(&mut self) -> ServeEvent;
    /// Request graceful termination and force it if necessary.
    async fn stop(self: Box<Self>);
}

/// Start the selected CLI with a configuration and readiness reporter.
#[cfg_attr(test, unimock::unimock(api = ServeLauncherMock))]
pub trait ServeLauncher: Send + Sync {
    /// Start a child and send its redacted diagnostics to the command output.
    fn start(
        &self,
        cli: &SelectedCli,
        config: &Path,
        host_origin: &HostOrigin,
        reporter: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError>;
}

/// Launch serve inside a process tree with the connect credentials removed.
///
/// Each serve gets a read end of one lifeline pipe as its stdin, with
/// `MOKLY_LIFELINE=stdin`. The launcher keeps both ends until it drops, so the
/// pipe ends when Connect ends, also after a kill that runs no cleanup.
pub struct SystemLauncher {
    groups: Arc<dyn ProcessGroups>,
    lifeline: Mutex<Option<(PipeReader, PipeWriter)>>,
}

impl SystemLauncher {
    /// Launch through the platform process group adapter. The first start opens the lifeline.
    pub fn new(groups: Arc<dyn ProcessGroups>) -> Self {
        Self {
            groups,
            lifeline: Mutex::new(None),
        }
    }

    /// Open the lifeline at the first start, and give each start its own read end.
    fn lifeline(&self) -> Result<PipeReader, LaunchError> {
        let mut lifeline = self.lifeline.lock().unwrap_or_else(PoisonError::into_inner);
        let (reader, _) = match &mut *lifeline {
            Some(ends) => ends,
            empty => match pipe() {
                Ok(ends) => empty.insert(ends),
                Err(source) => return Err(LaunchError::Lifeline(source)),
            },
        };
        match reader.try_clone() {
            Ok(reader) => Ok(reader),
            Err(source) => Err(LaunchError::Lifeline(source)),
        }
    }
}

impl ServeLauncher for SystemLauncher {
    fn start(
        &self,
        cli: &SelectedCli,
        config: &Path,
        host_origin: &HostOrigin,
        reporter: Arc<Reporter>,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let directory = config.parent().ok_or_else(|| {
            LaunchError::Spawn(io::Error::new(
                io::ErrorKind::InvalidInput,
                "the serve configuration has no parent directory",
            ))
        })?;
        let lifeline = self.lifeline()?;
        let mut command = Command::new(&cli.executable);
        command
            .current_dir(directory)
            .args(["serve", "--config"])
            .arg(config)
            .args(["--port", "0", "--host-origin", host_origin.as_str()])
            .env("MOKLY_OUTPUT", "json")
            .env("MOKLY_LIFELINE", "stdin");
        let (process, stdout) = ChildProcess::start(
            self.groups.clone(),
            command,
            Stdio::from(lifeline),
            Diagnostics::Redact,
            reporter.clone(),
        )?;
        Ok(Box::new(Running {
            process,
            stdout: BufReader::new(stdout),
            report: JsonReport::new(reporter),
        }))
    }
}

struct Running {
    process: ChildProcess,
    stdout: BufReader<ChildStdout>,
    report: JsonReport,
}

#[async_trait]
impl ServeProcess for Running {
    async fn event(&mut self) -> ServeEvent {
        let exit = tokio::select! {
            biased;
            exit = self.process.wait() => exit,
            address = self.report.read_ready(&mut self.stdout) => {
                if let Some(address) = address {
                    return ServeEvent::Ready(address);
                }
                self.process.wait().await
            }
        };
        let _ = tokio::time::timeout(STOP_LIMIT, self.report.drain(&mut self.stdout)).await;
        ServeEvent::exited(exit, self.report.outcome())
    }

    async fn stop(mut self: Box<Self>) {
        self.process.terminate();
        let _ = tokio::time::timeout(STOP_LIMIT, async {
            let mut sink = io::sink();
            tokio::join!(self.process.wait(), io::copy(&mut self.stdout, &mut sink))
        })
        .await;
        let _ = self.process.drain_diagnostics().await;
    }
}

#[cfg(test)]
#[path = "_tests_/launch_tests.rs"]
mod launch_tests;
