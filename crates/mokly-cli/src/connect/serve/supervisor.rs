//! Publish the serve state and keep one live loopback address for requests.

use std::net::SocketAddr;
use std::path::Path;
use std::pin::{Pin, pin};
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Duration;

use futures_util::FutureExt;
use futures_util::future::FusedFuture;
use mokly_link::wire::status::ServeState;
use mokly_model::host_origin::HostOrigin;
use tokio::time::Instant;
use tokio_util::sync::CancellationToken;

use crate::connect::backoff::{Backoff, Pause};
use crate::connect::checkout::Checkout;
use crate::connect::lines::Reporter;
use crate::connect::own_warnings::ConnectWarning;

use super::launch::{LaunchError, ServeEvent, ServeLauncher};
use super::select::{CliProbe, SelectedCli, select};

const HEALTHY: Duration = Duration::from_secs(60);

type Reselection<'a> = Pin<&'a mut (dyn FusedFuture<Output = SelectedCli> + Send)>;

enum ServeEnd {
    Exited(Option<Duration>),
    Replace(SelectedCli),
    Cancelled,
}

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
        let mut refresh = pin!(
            async {
                self.probe.install_finished().await;
                self.select(directory).await
            }
            .fuse()
        );
        let mut backoff = Backoff::default();
        let mut next = None;
        while !stop.is_cancelled() {
            let cli = match next.take() {
                Some(cli) => cli,
                None => {
                    (self.publish)(ServeState::Starting);
                    let Some(cli) = stop.run_until_cancelled(self.select(directory)).await else {
                        break;
                    };
                    cli
                }
            };
            let result = self.serve_once(&cli, refresh.as_mut(), stop).await;
            if stop.is_cancelled() {
                break;
            }
            let error = match result {
                Ok(ServeEnd::Cancelled) => break,
                Ok(ServeEnd::Replace(cli)) => {
                    backoff.reset();
                    next = Some(cli);
                    continue;
                }
                Ok(ServeEnd::Exited(ready_for)) => {
                    if ready_for.is_some_and(|elapsed| elapsed >= HEALTHY) {
                        backoff.reset();
                    }
                    None
                }
                Err(error) => Some(error),
            };
            let wait = backoff.next();
            let retry_in_seconds = wait.as_secs();
            if let Some(error) = error {
                self.reporter.warning(ConnectWarning::ServeStartFailed {
                    reason: error.reason(),
                    retry_in_seconds,
                });
            }
            if !self.probe.wait_for_install() || refresh.is_terminated() {
                (self.publish)(ServeState::Stopped { retry_in_seconds });
            }
            tokio::select! {
                biased;
                _ = stop.cancelled() => break,
                cli = refresh.as_mut() => {
                    (self.publish)(ServeState::Starting);
                    backoff.reset();
                    next = Some(cli);
                }
                _ = self.pause.wait(wait) => {}
            }
        }
    }

    async fn select(&self, directory: &Path) -> SelectedCli {
        select(
            self.probe,
            self.bundled,
            directory,
            &self.checkout.root,
            self.reporter.clone(),
        )
        .await
    }

    fn publish_ready(&self, cli: &SelectedCli) {
        (self.publish)(ServeState::Ready {
            source: cli.source,
            version: cli.version.clone(),
        });
    }

    async fn serve_once(
        &self,
        cli: &SelectedCli,
        mut refresh: Reselection<'_>,
        stop: &CancellationToken,
    ) -> Result<ServeEnd, LaunchError> {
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
                    return Ok(ServeEnd::Cancelled);
                }
                selected = refresh.as_mut() => {
                    if &selected == cli {
                        if self.probe.wait_for_install() && ready.is_some() {
                            self.publish_ready(cli);
                        }
                        continue;
                    }
                    self.address.set(None);
                    (self.publish)(ServeState::Starting);
                    process.stop().await;
                    return Ok(ServeEnd::Replace(selected));
                }
                event = process.event() => match event {
                    ServeEvent::Ready(address) if address.ip().is_loopback() && ready.is_none() => {
                        self.address.set(Some(address));
                        if !self.probe.wait_for_install() || refresh.is_terminated() {
                            self.publish_ready(cli);
                        }
                        ready = Some(Instant::now());
                    }
                    ServeEvent::Ready(_) => {}
                    ServeEvent::Exited => {
                        self.address.set(None);
                        return Ok(ServeEnd::Exited(ready.map(|since: Instant| since.elapsed())));
                    }
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/supervisor_tests.rs"]
mod supervisor_tests;

#[cfg(test)]
#[path = "_tests_/supervisor_install_tests.rs"]
mod supervisor_install_tests;
