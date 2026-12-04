//! Exchange the code and run the link, serve, and branch watcher together.

use std::sync::Arc;

use async_trait::async_trait;
use mokly_link::limits::LINK_VERSION;
use mokly_link::machine::{Machine, StatusBoard};
use mokly_link::wire::exchange::{AcceptedExchange, ExchangeRequest, Platform};
use mokly_link::wire::status::ServeState;
use tokio_util::sync::CancellationToken;

use crate::output::Style;
use crate::redaction::Redactor;

use super::backoff::{Backoff, Jitter, Pause, Retry};
use super::branch;
use super::checkout::{BranchValue, Checkout, CheckoutReader};
use super::exchange::{AttemptError, Exchange, ExchangeFailure};
use super::lines::{Lines, Output};
use super::link::Link;
use super::serve::launch::ServeLauncher;
use super::serve::select::{CliProbe, SelectedCli};
use super::serve::supervisor::{ServeAddress, Supervisor};
use super::settings::Settings;
use super::stop::Stop;

/// Validated inputs collected before the command attempts to exchange a code.
pub struct Prepared {
    /// Validated command options and machine label.
    pub settings: Settings,
    /// Git metadata and configuration path of the checkout.
    pub checkout: Checkout,
    /// Platform reported in the exchange.
    pub platform: Platform,
    /// The bundled executable and its version.
    pub bundled: SelectedCli,
    /// The identity of this checkout on this machine.
    pub checkout_id: String,
}

/// Runtime dependencies of the Connect command.
pub struct Services<'a> {
    /// Exchange HTTP adapter.
    pub exchange: &'a dyn Exchange,
    /// WebSocket and HTTP/2 machine role.
    pub machine: &'a dyn Machine,
    /// Launcher for each serve process.
    pub launcher: &'a dyn ServeLauncher,
    /// Probe for an installed checkout CLI.
    pub probe: &'a dyn CliProbe,
    /// Git reader for branch changes.
    pub checkout_reader: Arc<dyn CheckoutReader>,
    /// Wait for another attempt to exchange or open a socket.
    pub link_pause: &'a dyn Pause,
    /// Wait for another serve start.
    pub serve_pause: &'a dyn Pause,
    /// Random part of each link retry delay.
    pub jitter: &'a dyn Jitter,
}

/// Runs the prepared command with injected runtime services and output.
#[async_trait]
pub trait ConnectRun: Send + Sync {
    /// Run until the host ends the link, a signal arrives, or an exchange fails.
    async fn run(
        &self,
        prepared: &Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
        stop: &Stop,
    ) -> u8;
}

#[async_trait]
impl ConnectRun for Services<'_> {
    async fn run(
        &self,
        prepared: &Prepared,
        style: &Style,
        redactor: &Redactor,
        output: Arc<dyn Output>,
        stop: &Stop,
    ) -> u8 {
        let lines = Lines {
            output: output.as_ref(),
            style,
            redactor,
        };
        tokio::select! {
            biased;
            _ = stop.forced.cancelled() => 0,
            status = self.session(prepared, lines, stop, &output) => status,
        }
    }
}

impl Services<'_> {
    async fn session(
        &self,
        prepared: &Prepared,
        lines: Lines<'_>,
        stop: &Stop,
        output: &Arc<dyn Output>,
    ) -> u8 {
        if stop.requested.is_cancelled() {
            return 0;
        }
        let redactor = lines
            .redactor
            .clone()
            .with_secret(Some(prepared.settings.code.expose()));
        let lines = Lines {
            redactor: &redactor,
            ..lines
        };
        let retry = Retry {
            pause: self.link_pause,
            jitter: self.jitter,
            lines,
        };
        let mut backoff = Backoff::default();
        let exchange = self.exchange(prepared, &retry, &mut backoff);
        let answer = tokio::select! {
            biased;
            _ = stop.requested.cancelled() => return 0,
            result = exchange => match result {
                Ok(answer) => answer,
                Err(failure) => {
                    lines.refusal(failure);
                    return 1;
                }
            }
        };
        let redactor = redactor
            .clone()
            .with_secret(Some(answer.target.link_token().expose()));
        self.connected(
            prepared,
            &answer,
            Lines {
                redactor: &redactor,
                ..lines
            },
            stop,
            backoff,
            output,
        )
        .await;
        0
    }

    async fn exchange(
        &self,
        prepared: &Prepared,
        retry: &Retry<'_>,
        backoff: &mut Backoff,
    ) -> Result<AcceptedExchange, ExchangeFailure> {
        let checkout = &prepared.checkout;
        if matches!(checkout.branch, BranchValue::Invalid(_)) {
            retry.lines.branch_invalid();
        }
        let request = ExchangeRequest {
            code: prepared.settings.code.clone(),
            link_version: LINK_VERSION,
            mokly_version: prepared.bundled.version.clone(),
            platform: prepared.platform,
            machine_label: prepared.settings.label.clone(),
            checkout_id: prepared.checkout_id.clone(),
            repository: checkout.repository.clone(),
            config_path: checkout.config_path.clone(),
            branch: checkout.branch.wire(),
            head_sha: checkout.head_sha.clone(),
        };
        loop {
            match self
                .exchange
                .attempt(&prepared.settings.endpoint, &request)
                .await
            {
                Ok(answer) => return Ok(answer),
                Err(AttemptError::Refused(failure)) => return Err(failure),
                Err(AttemptError::Retry(floor)) => retry.wait(backoff, floor).await,
            }
        }
    }

    async fn connected(
        &self,
        prepared: &Prepared,
        answer: &AcceptedExchange,
        lines: Lines<'_>,
        stop: &Stop,
        backoff: Backoff,
        output: &Arc<dyn Output>,
    ) {
        let checkout = &prepared.checkout;
        let board = StatusBoard::new(ServeState::Starting, checkout.branch.wire());
        let address = ServeAddress::default();
        let serve_stop = CancellationToken::new();
        let serve_done = CancellationToken::new();
        let supervisor = Supervisor {
            launcher: self.launcher,
            probe: self.probe,
            bundled: &prepared.bundled,
            pause: self.serve_pause,
            checkout,
            board: &board,
            address: &address,
            lines,
            output,
        };
        let link = Link {
            machine: self.machine,
            board: &board,
            address: &address,
            lines,
            stop,
            serve_stop: &serve_stop,
            serve_done: &serve_done,
        };
        let retry = Retry {
            pause: self.link_pause,
            jitter: self.jitter,
            lines,
        };
        let watch = branch::watch(
            self.checkout_reader.clone(),
            checkout,
            &board,
            lines,
            &serve_stop,
        );
        let serve = async {
            supervisor.run(&serve_stop).await;
            serve_done.cancel();
        };
        tokio::join!(link.run(answer, backoff, &retry), serve, watch);
    }
}
