//! Supervise serve and publish the local checkout's protocol.

use std::path::Path;
use std::pin::pin;
use std::sync::Arc;

use async_trait::async_trait;
use mokly_host_protocol::{RequestError, ServeState};
use tokio::sync::{Notify, mpsc};
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::Pause;
use crate::connect::branch;
use crate::connect::checkout::{
    BranchValue, CheckoutError, CheckoutReader, GitCheckout, LocalCheckout,
};
use crate::connect::lines::Reporter;
use crate::connect::serve::launch::ServeLauncher;
use crate::connect::serve::select::{CliProbe, SelectedCli};
use crate::connect::serve::supervisor::{ServeAddress, ServeStatus, Supervisor};
use crate::connect::stop::Stop;
use mokly_model::fixed;

use super::lines::Lines;
use super::requests::{Action, Request};
use super::settings::Settings;
use super::stdout::{Enqueued, ProtocolOutput};

/// Checked inputs to the host lifecycle.
pub struct Prepared {
    /// Settings that the lifecycle needs before it starts the protocol.
    pub(super) settings: Settings,
    checkout: LocalCheckout,
    bundled: SelectedCli,
}

impl Prepared {
    /// Read the local checkout that contains the configuration.
    pub fn new(
        settings: Settings,
        config: &Path,
        reader: &GitCheckout,
        bundled: SelectedCli,
    ) -> Result<Self, CheckoutError> {
        Ok(Self {
            settings,
            checkout: reader.read_local(config)?,
            bundled,
        })
    }
}

/// Run a prepared host with the supplied input, output, and stop tokens.
#[async_trait]
pub trait HostRun: Send + Sync {
    /// Publish the protocol and shut down serve when the input or signals end the run.
    async fn run(
        &self,
        prepared: &Prepared,
        input: mpsc::Receiver<Vec<u8>>,
        output: Box<dyn ProtocolOutput>,
        stop: &Stop,
    ) -> u8;
}

/// The injected serve and Git services of the host.
pub struct Services<'a> {
    /// Start a supervised serve process.
    pub launcher: &'a dyn ServeLauncher,
    /// Check whether a checkout CLI supports the serve host option.
    pub probe: &'a dyn CliProbe,
    /// Read changes to the Git branch.
    pub checkout_reader: Arc<dyn CheckoutReader>,
    /// Wait before the next serve start.
    pub serve_pause: &'a dyn Pause,
    /// Wait between branch polls.
    pub branch_pause: &'a dyn Pause,
    /// Write host and serve diagnostics to stderr.
    pub reporter: &'a Arc<Reporter>,
}

#[async_trait]
impl HostRun for Services<'_> {
    async fn run(
        &self,
        prepared: &Prepared,
        mut input: mpsc::Receiver<Vec<u8>>,
        output: Box<dyn ProtocolOutput>,
        stop: &Stop,
    ) -> u8 {
        let checkout = &prepared.checkout;
        let lines = Lines::start(output, checkout.branch.wire());
        let restart = Notify::new();
        let workers_stop = CancellationToken::new();
        let supervisor = Supervisor {
            launcher: self.launcher,
            probe: self.probe,
            bundled: &prepared.bundled,
            pause: self.serve_pause,
            checkout,
            host_origin: &prepared.settings.host_origin,
            publish: &|status| lines.serve(serve_state(status)),
            launched: &|_| {},
            restart: Some(&restart),
            address: &ServeAddress::default(),
            reporter: self.reporter,
        };
        let publish_branch = |branch: &BranchValue| lines.branch(branch.wire());
        let watch = branch::watch(
            self.checkout_reader.clone(),
            checkout,
            &publish_branch,
            self.branch_pause,
            &workers_stop,
        );
        let mut workers = pin!(async {
            tokio::join!(supervisor.run(&workers_stop), watch);
        });
        loop {
            tokio::select! {
                biased;
                _ = stop.forced.cancelled() => {
                    lines.goodbye();
                    return 0;
                }
                _ = stop.requested.cancelled() => break,
                _ = &mut workers => {
                    lines.goodbye();
                    return 0;
                }
                line = input.recv() => {
                    if let Some(line) = line {
                        if answer(&lines, &restart, &line) == Enqueued::Continue {
                            continue;
                        }
                        self.reporter.write_warning(&fixed!(
                            "The host command stops, because standard output was not read and the waiting answers passed 16 MiB."
                        ).into());
                    }
                    stop.request();
                    break;
                }
            }
        }
        lines.goodbye();
        workers_stop.cancel();
        tokio::select! {
            biased;
            _ = stop.forced.cancelled() => {}
            _ = &mut workers => {}
        }
        0
    }
}

fn serve_state(status: ServeStatus<'_>) -> ServeState {
    match status {
        ServeStatus::Starting => ServeState::Starting,
        ServeStatus::Ready { address, .. } => ServeState::Ready {
            url: format!("http://{address}"),
        },
        ServeStatus::Stopped { retry_in_seconds } => ServeState::Stopped { retry_in_seconds },
        ServeStatus::Failed {
            retry_in_seconds,
            message,
        } => ServeState::Failed {
            retry_in_seconds,
            message,
        },
    }
}

fn answer(lines: &Lines, restart: &Notify, input: &[u8]) -> Enqueued {
    let Some(request) = Request::parse(input) else {
        return Enqueued::Continue;
    };
    let error = match request.action {
        Action::StartServe => None,
        Action::Invalid => Some(RequestError::invalid()),
        Action::Unknown => Some(RequestError::unknown()),
    };
    let result = lines.answer(&request.id, error);
    if result == Enqueued::Continue && request.action == Action::StartServe {
        restart.notify_waiters();
    }
    result
}

#[cfg(test)]
#[path = "_tests_/run_tests.rs"]
mod run_tests;
