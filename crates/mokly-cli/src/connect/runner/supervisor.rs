//! Run the embedded agent runner and restart it after an early exit.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use async_trait::async_trait;
use runner_cli::{AgentProcesses, Composition};
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Runner, Settings, Shutdown};
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::{Backoff, Pause};
use crate::connect::lines::Reporter;
use crate::connect::run::Prepared;
use crate::redaction::Message;

use super::helpers::{helper_commands, launch_path};
use super::mcp::McpFile;
use super::settings::{RunnerInputs, settings};

const HEALTHY: Duration = Duration::from_secs(60);

/// Run one instance until it fails, returns, or finishes its shutdown.
#[async_trait]
pub trait EmbeddedRunner: Send + Sync {
    /// Run the agent driver and link protocol with the host's shutdown future.
    async fn run(
        &self,
        settings: Settings,
        connector: Arc<dyn Connector>,
        helpers: HelperCommands,
        filter: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error>;

    /// Kill each agent process that a run of this runner started and that still runs.
    /// Return after each process has exited. It keeps the handle, so that each later
    /// agent start of this runner is refused.
    async fn force_stop_agents(&self);

    /// Kill each agent process of the stopped runs that still runs, return after
    /// each one has exited, and give the next run a new handle, because a
    /// force-stopped handle refuses each later agent start.
    async fn force_stop_agents_for_restart(&self);
}

/// Use the standard services of the pinned agent runner.
#[derive(Default)]
pub struct ComposedRunner {
    /// The handle of the current run. A restart replaces it only after its force stop returned.
    processes: Mutex<AgentProcesses>,
}

impl ComposedRunner {
    /// Clone the current handle. The lock is released before the caller awaits.
    fn current(&self) -> AgentProcesses {
        self.processes
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

#[async_trait]
impl EmbeddedRunner for ComposedRunner {
    async fn run(
        &self,
        settings: Settings,
        connector: Arc<dyn Connector>,
        helpers: HelperCommands,
        filter: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        Box::new(
            Composition::new(settings, connector, helpers)
                .with_filter(filter)
                .with_agent_processes(self.current()),
        )
        .run(shutdown)
        .await
    }

    async fn force_stop_agents(&self) {
        self.current().force_stop().await;
    }

    async fn force_stop_agents_for_restart(&self) {
        self.current().force_stop().await;
        *self
            .processes
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = AgentProcesses::default();
    }
}

/// Prepare the registration once and supervise the runner for the session.
pub(in crate::connect) struct RunnerSupervisor<'a> {
    /// Runner implementation to start on each attempt.
    pub(in crate::connect) runner: &'a dyn EmbeddedRunner,
    /// Mask the link token on every runner start.
    pub(in crate::connect) filter: &'a Arc<OutputFilter>,
    /// Write the MCP entry before the first attempt.
    pub(in crate::connect) mcp: &'a dyn McpFile,
    /// Wait after a runner returns before shutdown.
    pub(in crate::connect) pause: &'a dyn Pause,
    /// Redact secrets in recovery warnings.
    pub(in crate::connect) reporter: &'a Reporter,
}

impl RunnerSupervisor<'_> {
    /// Keep the runner active until the link session ends.
    pub(in crate::connect) async fn run(
        &self,
        prepared: &Prepared,
        inputs: &RunnerInputs,
        origin: Option<SocketAddr>,
        connector: Arc<dyn Connector>,
        stop: &CancellationToken,
    ) {
        let executable = launch_path(&prepared.bundled.executable);
        let registered = match self.mcp.write(&inputs.mcp_file, &executable, origin) {
            Ok(()) => true,
            Err(error) => {
                self.reporter.warning(
                    &Message::new()
                        .fixed("Connect could not register the Mokly MCP server: ")
                        .append(error.reason())
                        .fixed("."),
                );
                false
            }
        };
        let helpers = helper_commands(executable);
        let mut backoff = Backoff::default();
        while !stop.is_cancelled() {
            let start = Instant::now();
            let result = match settings(prepared, inputs, registered) {
                Ok(settings) => {
                    self.runner
                        .run(
                            settings,
                            connector.clone(),
                            helpers.clone(),
                            self.filter.clone(),
                            Box::pin(stop.clone().cancelled_owned()),
                        )
                        .await
                }
                Err(error) => Err(error),
            };
            if stop.is_cancelled() {
                return;
            }
            if start.elapsed() >= HEALTHY {
                backoff.reset();
            }
            let delay = backoff.next();
            let reason = match result {
                Ok(()) => Message::from("it exited"),
                Err(error) => Message::new().input(error),
            };
            self.reporter.warning(
                &Message::new()
                    .fixed("The agent runner stopped: ")
                    .append(reason)
                    .fixed(". Retrying in ")
                    .computed(delay.as_secs())
                    .fixed(" s."),
            );
            self.runner.force_stop_agents_for_restart().await;
            stop.run_until_cancelled(self.pause.wait(delay)).await;
        }
    }
}
