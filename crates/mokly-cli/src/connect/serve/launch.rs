//! Launch serve and consume its readiness report and exit.

use std::net::SocketAddr;
use std::path::Path;
use std::process::Command;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mokly_platform::processes::ProcessGroups;
use thiserror::Error;
use tokio::io::{self, AsyncBufReadExt, BufReader};
use tokio::process::ChildStdout;

use crate::connect::lines::Output;
use crate::redaction::Redactor;

use super::process::ChildProcess;
use super::report::ServeReport;
use super::select::SelectedCli;

const STOP_LIMIT: Duration = Duration::from_secs(10);
const REPORT_BYTES: usize = 1024;

/// Serve could not start in an owned process tree.
#[derive(Debug, Error)]
pub enum LaunchError {
    /// The child or its output pipe could not start.
    #[error("[mokly-cli/connect] serve process could not start")]
    Start,
}

/// Observable events from one serve process.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ServeEvent {
    /// Serve reports its loopback listening address.
    Ready(SocketAddr),
    /// The serve process exited.
    Exited,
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
pub trait ServeLauncher: Send + Sync {
    /// Start a child and send its redacted diagnostics to the command output.
    fn start(
        &self,
        cli: &SelectedCli,
        config: &Path,
        output: Arc<dyn Output>,
        redactor: &Redactor,
    ) -> Result<Box<dyn ServeProcess>, LaunchError>;
}

/// Launch serve inside a process tree with the connect credentials removed.
pub struct SystemLauncher {
    /// Platform process group adapter.
    pub groups: Arc<dyn ProcessGroups>,
    /// Reporter to configure and read for each start.
    pub report: Arc<dyn ServeReport>,
}

impl ServeLauncher for SystemLauncher {
    fn start(
        &self,
        cli: &SelectedCli,
        config: &Path,
        output: Arc<dyn Output>,
        redactor: &Redactor,
    ) -> Result<Box<dyn ServeProcess>, LaunchError> {
        let directory = config.parent().ok_or(LaunchError::Start)?;
        let mut command = Command::new(&cli.executable);
        command
            .current_dir(directory)
            .args(["serve", "--config"])
            .arg(config)
            .args(["--port", "0"]);
        self.report.configure(&mut command);
        let (process, stdout) =
            ChildProcess::start_reporting(self.groups.clone(), command, output, redactor)?;
        Ok(Box::new(Running {
            process,
            stdout: BufReader::new(stdout),
            report: self.report.clone(),
        }))
    }
}

struct Running {
    process: ChildProcess,
    stdout: BufReader<ChildStdout>,
    report: Arc<dyn ServeReport>,
}

#[async_trait]
impl ServeProcess for Running {
    async fn event(&mut self) -> ServeEvent {
        tokio::select! {
            biased;
            _ = self.process.wait() => ServeEvent::Exited,
            address = read_ready(&mut self.stdout, self.report.as_ref()) => {
                if let Some(address) = address {
                    ServeEvent::Ready(address)
                } else {
                    self.process.wait().await;
                    ServeEvent::Exited
                }
            }
        }
    }

    async fn stop(mut self: Box<Self>) {
        self.process.terminate();
        let _ = tokio::time::timeout(STOP_LIMIT, async {
            let mut sink = io::sink();
            tokio::join!(self.process.wait(), io::copy(&mut self.stdout, &mut sink))
        })
        .await;
        self.process.drain_diagnostics().await;
    }
}

/// Bound the line retained in memory while consuming all of stdout.
async fn read_ready(
    stdout: &mut BufReader<ChildStdout>,
    report: &dyn ServeReport,
) -> Option<SocketAddr> {
    let mut line = Vec::new();
    loop {
        let input = stdout.fill_buf().await.ok()?;
        if input.is_empty() {
            return None;
        }
        let newline = input.iter().position(|byte| *byte == b'\n');
        let count = newline.map_or(input.len(), |index| index + 1);
        let retained = count.min((REPORT_BYTES + 1).saturating_sub(line.len()));
        line.extend_from_slice(&input[..retained]);
        stdout.consume(count);
        if newline.is_some() {
            if line.len() <= REPORT_BYTES
                && let Ok(text) = str::from_utf8(&line)
                && let Some(address) = report.ready(text.trim_end_matches(['\r', '\n']))
            {
                return Some(address);
            }
            line.clear();
        }
    }
}
