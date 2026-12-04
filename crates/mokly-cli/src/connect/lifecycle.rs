//! Own the runtime, terminal signals, and final cleanup of a Connect run.
//!
//! After the command returns, the lifecycle gives the runtime up to one
//! second to drop its tasks. Dropping a runner agent task ends its process
//! group. The lifecycle deletes the run folder after this wait.

use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use tokio::runtime::Builder;

use crate::codes::Code;
use crate::output::Style;
use crate::redaction::Redactor;

use super::lines::Output;
use super::run::{ConnectRun, Prepared};
use super::signals::SignalSource;
use super::stop::Stop;
use super::warnings::WarningSink;

/// Run the prepared command and release the resources it owns.
pub trait Lifecycle {
    /// Run Connect and return its process exit status.
    fn run(
        &self,
        prepared: Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
    ) -> u8;
}

/// Run Connect in a runtime that owns its signals and tasks.
pub struct CommandLifecycle<'a> {
    /// Command to run after signal setup succeeds.
    pub command: &'a dyn ConnectRun,
    /// Source of stop signals for this run.
    pub signals: &'a dyn SignalSource,
    /// Reporter for recovery warnings with the current redactor.
    pub warnings: WarningSink,
}

impl Lifecycle for CommandLifecycle<'_> {
    fn run(
        &self,
        prepared: Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
    ) -> u8 {
        let status = match Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
        {
            Ok(runtime) => {
                let status = runtime.block_on(self.run_command(&prepared, style, redactor, output));
                runtime.shutdown_timeout(Duration::from_secs(1));
                status
            }
            Err(_) => {
                output.stderr(&style.error(
                    Code::ServerFailed,
                    "The Connect runtime could not start.",
                    redactor,
                ));
                1
            }
        };
        if let Some(runner) = prepared.runner
            && let Err(error) = runner.delete()
        {
            self.warnings.warning(&format!(
                "Connect could not delete the agent runner files: {error}."
            ));
        }
        status
    }
}

impl CommandLifecycle<'_> {
    async fn run_command(
        &self,
        prepared: &Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
    ) -> u8 {
        let Ok(mut signals) = self.signals.open() else {
            output.stderr(&style.error(
                Code::ServerFailed,
                "Connect could not handle terminal signals.",
                redactor,
            ));
            return 1;
        };
        let stop = Stop::default();
        let mut command = pin!(self.command.run(prepared, style, redactor, output, &stop));
        tokio::select! {
            biased;
            _ = stop.follow(signals.as_mut()) => command.await,
            status = &mut command => status,
        }
    }
}
