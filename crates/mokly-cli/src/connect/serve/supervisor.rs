//! Publish the serve state and keep one live loopback address for requests.

use std::net::SocketAddr;
use std::pin::pin;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Duration;

use mokly_model::host_origin::HostOrigin;
use tokio::sync::Notify;
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::{Backoff, Pause};
use crate::connect::checkout::LocalCheckout;
use crate::connect::lines::Reporter;
use crate::connect::own_warnings::ConnectWarning;

use super::launch::{LaunchError, ServeEvent, ServeLauncher};
use super::select::{CliProbe, SelectedCli, select};

const HEALTHY: Duration = Duration::from_secs(60);
const LAUNCH_REASON_BYTES: usize = 64 * 1024;

#[derive(Clone, Default)]
/// The current live address, shared with callers that forward requests.
pub(crate) struct ServeAddress(Arc<RwLock<Option<SocketAddr>>>);

impl ServeAddress {
    /// Return the address only while serve is ready.
    pub(in crate::connect) fn get(&self) -> Option<SocketAddr> {
        *self.0.read().unwrap_or_else(PoisonError::into_inner)
    }

    fn set(&self, value: Option<SocketAddr>) {
        *self.0.write().unwrap_or_else(PoisonError::into_inner) = value;
    }
}

/// State shared before each command converts it to its own wire format.
pub(crate) enum ServeStatus<'a> {
    /// The CLI is being selected or is waiting to report ready.
    Starting,
    /// Serve can answer requests.
    Ready {
        /// The CLI that runs serve.
        cli: &'a SelectedCli,
        /// The address of serve's HTTP listener.
        address: SocketAddr,
    },
    /// Serve exited with status zero.
    Stopped {
        /// Delay in whole seconds before the next start.
        retry_in_seconds: u64,
    },
    /// Serve failed to start or exited unsuccessfully.
    Failed {
        /// Delay in whole seconds before the next start.
        retry_in_seconds: u64,
        /// Redacted launch reason or exit diagnostic, when available.
        message: Option<String>,
    },
}

/// Start serve for one checkout and restart it when it exits.
pub(crate) struct Supervisor<'a> {
    /// Start each selected serve process.
    pub(crate) launcher: &'a dyn ServeLauncher,
    /// Find and check a CLI installed in the checkout.
    pub(crate) probe: &'a dyn CliProbe,
    /// Wait between attempts.
    pub(crate) pause: &'a dyn Pause,
    /// CLI to use when the checkout has no compatible install.
    pub(crate) bundled: &'a SelectedCli,
    /// Work tree and configuration to serve.
    pub(crate) checkout: &'a LocalCheckout,
    /// The browser origin supplied by the host, in its serialized form.
    pub(crate) host_origin: &'a HostOrigin,
    /// Publish each serve status to the caller.
    pub(crate) publish: &'a (dyn Fn(ServeStatus<'_>) + Send + Sync),
    /// Report a successful launch before waiting for readiness.
    pub(crate) launched: &'a (dyn Fn(&SelectedCli) + Send + Sync),
    /// End only the current retry pause, when the caller supports that request.
    pub(crate) restart: Option<&'a Notify>,
    /// Live address for callers that forward requests.
    pub(crate) address: &'a ServeAddress,
    /// Relay the child's diagnostics and warnings.
    pub(crate) reporter: &'a Arc<Reporter>,
}

impl Supervisor<'_> {
    /// Supervise serve until the caller requests shutdown.
    pub(crate) async fn run(&self, stop: &CancellationToken) {
        let Some(directory) = self.checkout.config.parent() else {
            return;
        };
        let mut backoff = Backoff::default();
        let disabled = Notify::new();
        let restart = self.restart.unwrap_or(&disabled);
        loop {
            (self.publish)(ServeStatus::Starting);
            let selection = select(
                self.probe,
                self.bundled,
                directory,
                &self.checkout.root,
                self.reporter.clone(),
            );
            let Some(cli) = stop.run_until_cancelled(selection).await else {
                break;
            };
            let outcome = self.serve_once(&cli, stop).await;
            if stop.is_cancelled() {
                break;
            }
            if matches!(&outcome, Ok(exit) if exit.ready_for.is_some_and(|elapsed| elapsed >= HEALTHY))
            {
                backoff.reset();
            }
            let wait = backoff.next();
            let retry_in_seconds = wait.as_secs();
            let status = match outcome {
                Ok(exit) => match exit.end {
                    ServeEnd::Stopped => ServeStatus::Stopped { retry_in_seconds },
                    ServeEnd::Failed(message) => ServeStatus::Failed {
                        retry_in_seconds,
                        message,
                    },
                },
                Err(error) => {
                    let reason = error.reason();
                    self.reporter.warning(ConnectWarning::ServeStartFailed {
                        reason,
                        retry_in_seconds,
                    });
                    let text = self.reporter.redact_input(reason);
                    let end = text.floor_char_boundary(LAUNCH_REASON_BYTES.min(text.len()));
                    ServeStatus::Failed {
                        retry_in_seconds,
                        message: Some(text[..end].to_owned()),
                    }
                }
            };
            let mut start_now = pin!(restart.notified());
            start_now.as_mut().enable();
            (self.publish)(status);
            tokio::select! {
                biased;
                _ = stop.cancelled() => break,
                _ = &mut start_now => {}
                _ = self.pause.wait(wait) => {}
            }
        }
    }

    async fn serve_once(
        &self,
        cli: &SelectedCli,
        stop: &CancellationToken,
    ) -> Result<ServeOutcome, LaunchError> {
        let mut process = self.launcher.start(
            cli,
            &self.checkout.config,
            self.host_origin,
            self.reporter.clone(),
        )?;
        (self.launched)(cli);
        let mut ready = None;
        loop {
            tokio::select! {
                biased;
                _ = stop.cancelled() => {
                    self.address.set(None);
                    process.stop().await;
                    return Ok(ServeOutcome::default());
                }
                event = process.event() => match event {
                    ServeEvent::Ready(address) if address.ip().is_loopback() && ready.is_none() => {
                        self.address.set(Some(address));
                        (self.publish)(ServeStatus::Ready { cli, address });
                        ready = Some(Instant::now());
                    }
                    ServeEvent::Ready(_) => {}
                    ServeEvent::Exited { success, error } => {
                        self.address.set(None);
                        return Ok(ServeOutcome {
                            ready_for: ready.map(|since: Instant| since.elapsed()),
                            end: if success { ServeEnd::Stopped } else { ServeEnd::Failed(error) },
                        });
                    }
                }
            }
        }
    }
}

#[derive(Default)]
struct ServeOutcome {
    ready_for: Option<Duration>,
    end: ServeEnd,
}

#[derive(Default)]
enum ServeEnd {
    #[default]
    Stopped,
    Failed(Option<String>),
}

#[cfg(test)]
#[path = "_tests_/supervisor_tests.rs"]
mod supervisor_tests;
