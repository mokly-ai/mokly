//! Publish the serve state and keep one live loopback address for requests.

use std::net::SocketAddr;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Duration;

use mokly_link::machine::StatusBoard;
use mokly_link::wire::status::ServeState;
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::{Backoff, Pause};
use crate::connect::checkout::Checkout;
use crate::connect::lines::{Lines, Output};

use super::launch::{ServeEvent, ServeLauncher};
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
    pub(in crate::connect) board: &'a StatusBoard,
    pub(in crate::connect) address: &'a ServeAddress,
    pub(in crate::connect) lines: Lines<'a>,
    pub(in crate::connect) output: &'a Arc<dyn Output>,
}

impl Supervisor<'_> {
    pub(in crate::connect) async fn run(&self, stop: &CancellationToken) {
        let Some(directory) = self.checkout.config.parent() else {
            return;
        };
        let mut backoff = Backoff::default();
        loop {
            self.board.set_serve(ServeState::Starting);
            let selection = select(self.probe, self.bundled, directory, &self.checkout.root);
            let Some(cli) = stop.run_until_cancelled(selection).await else {
                break;
            };
            let ready_for = self.serve_once(&cli, stop).await;
            if stop.is_cancelled() {
                break;
            }
            if ready_for.is_some_and(|elapsed| elapsed >= HEALTHY) {
                backoff.reset();
            }
            let wait = backoff.next();
            self.board.set_serve(ServeState::Stopped {
                retry_in_seconds: wait.as_secs(),
            });
            if stop
                .run_until_cancelled(self.pause.wait(wait))
                .await
                .is_none()
            {
                break;
            }
        }
    }

    async fn serve_once(&self, cli: &SelectedCli, stop: &CancellationToken) -> Option<Duration> {
        let Ok(mut process) = self.launcher.start(
            cli,
            &self.checkout.config,
            self.output.clone(),
            self.lines.redactor,
        ) else {
            tracing::warn!("could not start the Connect serve process");
            return None;
        };
        self.lines.serve(cli.source, &cli.version);
        let mut ready = None;
        loop {
            tokio::select! {
                biased;
                _ = stop.cancelled() => {
                    self.address.set(None);
                    process.stop().await;
                    return None;
                }
                event = process.event() => match event {
                    ServeEvent::Ready(address) if address.ip().is_loopback() && ready.is_none() => {
                        self.address.set(Some(address));
                        self.board.set_serve(ServeState::Ready {
                            source: cli.source,
                            version: cli.version.clone(),
                        });
                        ready = Some(Instant::now());
                    }
                    ServeEvent::Ready(_) => {}
                    ServeEvent::Exited => {
                        self.address.set(None);
                        return ready.map(|since: Instant| since.elapsed());
                    }
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/supervisor_tests.rs"]
mod supervisor_tests;
