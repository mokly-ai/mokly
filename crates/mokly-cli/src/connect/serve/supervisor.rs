//! Publish the serve state and keep one live loopback address for requests.

use std::net::SocketAddr;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Duration;

use mokly_link::wire::status::ServeState;
use mokly_model::host_origin::HostOrigin;
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::{Backoff, Pause};
use crate::connect::checkout::Checkout;
use crate::connect::lines::Reporter;
use crate::redaction::Message;

use super::launch::{LaunchError, ServeEvent, ServeLauncher};
use super::select::{CliProbe, SelectedCli, select};

const HEALTHY: Duration = Duration::from_secs(60);

#[derive(Clone, Default)]
pub(in crate::connect) struct ServeAddress(Arc<RwLock<Option<SocketAddr>>>);

impl ServeAddress {
    pub(in crate::connect) fn get(&self) -> Option<SocketAddr> {
        *self.0.read().unwrap_or_else(PoisonError::into_inner)
    }

    fn set(&self, value: Option<SocketAddr>) {
        *self.0.write().unwrap_or_else(PoisonError::into_inner) = value;
    }
}

pub(in crate::connect) struct Supervisor<'a> {
    pub(in crate::connect) launcher: &'a dyn ServeLauncher,
    pub(in crate::connect) probe: &'a dyn CliProbe,
    pub(in crate::connect) pause: &'a dyn Pause,
    pub(in crate::connect) bundled: &'a SelectedCli,
    pub(in crate::connect) checkout: &'a Checkout,
    /// The browser origin that the host supplied with the exchange, in its serialized form.
    pub(in crate::connect) host_origin: &'a HostOrigin,
    pub(in crate::connect) publish: &'a (dyn Fn(ServeState) + Send + Sync),
    pub(in crate::connect) address: &'a ServeAddress,
    pub(in crate::connect) reporter: &'a Arc<Reporter>,
}

impl Supervisor<'_> {
    pub(in crate::connect) async fn run(&self, stop: &CancellationToken) {
        let Some(directory) = self.checkout.config.parent() else {
            return;
        };
        let mut backoff = Backoff::default();
        loop {
            (self.publish)(ServeState::Starting);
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
            let ready_for = self.serve_once(&cli, stop).await;
            if stop.is_cancelled() {
                break;
            }
            if matches!(ready_for, Ok(Some(elapsed)) if elapsed >= HEALTHY) {
                backoff.reset();
            }
            let wait = backoff.next();
            let retry_in_seconds = wait.as_secs();
            if let Err(error) = ready_for {
                self.reporter.warning(
                    &Message::new()
                        .fixed("Serve could not start: ")
                        .input(error.reason())
                        .fixed(". Retrying in ")
                        .computed(retry_in_seconds)
                        .fixed(" s."),
                );
            }
            (self.publish)(ServeState::Stopped { retry_in_seconds });
            if stop
                .run_until_cancelled(self.pause.wait(wait))
                .await
                .is_none()
            {
                break;
            }
        }
    }

    async fn serve_once(
        &self,
        cli: &SelectedCli,
        stop: &CancellationToken,
    ) -> Result<Option<Duration>, LaunchError> {
        let mut process = self.launcher.start(
            cli,
            &self.checkout.config,
            self.host_origin,
            self.reporter.clone(),
        )?;
        self.reporter.lines().serve(cli.source, &cli.version);
        let mut ready = None;
        loop {
            tokio::select! {
                biased;
                _ = stop.cancelled() => {
                    self.address.set(None);
                    process.stop().await;
                    return Ok(None);
                }
                event = process.event() => match event {
                    ServeEvent::Ready(address) if address.ip().is_loopback() && ready.is_none() => {
                        self.address.set(Some(address));
                        (self.publish)(ServeState::Ready {
                            source: cli.source,
                            version: cli.version.clone(),
                        });
                        ready = Some(Instant::now());
                    }
                    ServeEvent::Ready(_) => {}
                    ServeEvent::Exited => {
                        self.address.set(None);
                        return Ok(ready.map(|since: Instant| since.elapsed()));
                    }
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/supervisor_tests.rs"]
mod supervisor_tests;
