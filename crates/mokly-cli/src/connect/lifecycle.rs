//! Own the runtime, terminal signals, and final cleanup of a Connect run.
//!
//! The signal source starts before the runtime and stays registered through
//! run folder cleanup. It can collect signals while the command thread blocks.
//!
//! The command ends its agent processes before it returns. After the command
//! returns, the lifecycle gives the other runtime tasks up to one second to
//! end. The lifecycle deletes the run folder after this wait.

use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use tokio::runtime::Builder;

use crate::codes::Code;
use crate::output::Style;
use crate::redaction::{Message, Redactor};

use super::lines::Output;
use super::run::{ConnectRun, Prepared};
use super::signals::{SignalSource, StopSignals};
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
        let mut signals = self.signals.open();
        let status = match signals.as_mut() {
            Ok(signals) => self.run_command(&prepared, style, redactor, output, signals.as_mut()),
            Err(_) => {
                output.stderr(&style.error(
                    Code::ServerFailed,
                    "Connect could not handle terminal signals.",
                    redactor,
                ));
                1
            }
        };
        if let Some(runner) = prepared.runner
            && let Err(error) = runner.delete()
        {
            self.warnings.warning(
                &Message::new()
                    .fixed("Connect could not delete the agent runner files: ")
                    .input(error)
                    .fixed("."),
            );
        }
        status
    }
}

impl CommandLifecycle<'_> {
    fn run_command(
        &self,
        prepared: &Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
        signals: &mut dyn StopSignals,
    ) -> u8 {
        let Ok(runtime) = Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
        else {
            output.stderr(&style.error(
                Code::ServerFailed,
                "The Connect runtime could not start.",
                redactor,
            ));
            return 1;
        };
        let status = runtime.block_on(async {
            let stop = Stop::default();
            let mut command = pin!(self.command.run(prepared, style, redactor, output, &stop));
            tokio::select! {
                biased;
                _ = stop.follow(signals) => command.await,
                status = &mut command => status,
            }
        });
        runtime.shutdown_timeout(Duration::from_secs(1));
        status
    }
}
