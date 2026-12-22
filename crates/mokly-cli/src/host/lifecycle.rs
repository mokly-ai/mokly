//! Start the runtime and input sources before any protocol line can be written.

use std::fs;
use std::io;
use std::path::Path;
use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use mokly_sidecar::workers::Clock;
use thiserror::Error;
use tokio::runtime::Builder;

use crate::connect::lines::Reporter;
use crate::connect::signals::SignalSource;
use crate::connect::stop::Stop;
use crate::redaction::Message;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use super::input::InputSource;
use super::run::{HostRun, Prepared};
use super::stdout::ProtocolOutput;

/// One of the host services could not start.
#[derive(Debug, Error)]
pub enum StartupError {
    /// The signal handlers could not start.
    #[error("[mokly-cli/host] could not handle terminal signals: {0}")]
    Signals(#[source] io::Error),
    /// The runtime could not start.
    #[error("[mokly-cli/host] could not start the runtime: {0}")]
    Runtime(#[source] io::Error),
    /// The standard input reader could not start.
    #[error("[mokly-cli/host] could not open the standard input reader: {0}")]
    Input(#[source] io::Error),
}

impl StartupError {
    /// Give a fixed plain diagnostic for the service that failed.
    pub fn detail(&self) -> Fixed {
        match self {
            Self::Signals(_) => fixed!("The host command could not handle terminal signals."),
            Self::Runtime(_) => fixed!("The host command runtime could not start."),
            Self::Input(_) => fixed!("The host command could not start its standard input reader."),
        }
    }
}

/// The command status and whether a later signal forced shutdown.
pub struct RunExit {
    /// Process exit status.
    pub status: u8,
    /// Whether a forced stop cut short the usual cleanup.
    pub forced: bool,
}

/// Run a prepared host from startup through shutdown.
pub trait Lifecycle {
    /// Start the services, then run the protocol.
    fn run(
        &self,
        prepared: &Prepared,
        output: Box<dyn ProtocolOutput>,
    ) -> Result<RunExit, StartupError>;
}

/// Own the runtime and signal handlers for one host process.
pub struct CommandLifecycle<'a> {
    /// Run the host with the inputs that startup prepared.
    pub command: &'a dyn HostRun,
    /// Listen for signals before the host writes hello.
    pub signals: &'a dyn SignalSource,
    /// Stamp outside shutdown requests in the signal source's clock epoch.
    pub clock: Arc<dyn Clock>,
    /// Read requests and detect when standard input ends.
    pub input: &'a dyn InputSource,
    /// Report a failure to create the state folder.
    pub reporter: &'a Reporter,
}

impl Lifecycle for CommandLifecycle<'_> {
    fn run(
        &self,
        prepared: &Prepared,
        output: Box<dyn ProtocolOutput>,
    ) -> Result<RunExit, StartupError> {
        let mut signals = match self.signals.open() {
            Ok(signals) => signals,
            Err(error) => return Err(StartupError::Signals(error)),
        };
        let runtime = match Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
        {
            Ok(runtime) => runtime,
            Err(error) => return Err(StartupError::Runtime(error)),
        };
        let input = match self.input.open() {
            Ok(input) => input,
            Err(error) => return Err(StartupError::Input(error)),
        };
        create_state(&prepared.settings.state, self.reporter);
        let stop = Stop::with_clock(self.clock.clone());
        let status = runtime.block_on(async {
            let mut command = pin!(self.command.run(prepared, input, output, &stop));
            tokio::select! {
                biased;
                _ = stop.follow(signals.as_mut()) => command.await,
                status = &mut command => status,
            }
        });
        let forced = stop.forced.is_cancelled();
        if forced {
            runtime.shutdown_background();
        } else {
            runtime.shutdown_timeout(Duration::from_secs(1));
        }
        Ok(RunExit { status, forced })
    }
}

fn create_state(path: &Path, reporter: &Reporter) {
    if let Err(error) = fs::create_dir_all(path) {
        reporter.write_warning(
            &Message::new()
                .fixed(fixed!(
                    "The host command could not create its state folder: "
                ))
                .input(error)
                .fixed(fixed!(".")),
        );
    }
}
