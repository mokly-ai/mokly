//! Exchange the code and coordinate the link, Serve, and agent runner.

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
use super::lines::{Lines, LinkOutput, Output};
use super::link::Link;
use super::origin::{Forwarding, OriginBinder};
use super::runner::channel::{ChannelSlot, LinkConnector};
use super::runner::mcp::McpFile;
use super::runner::settings::RunnerInputs;
use super::runner::supervisor::{EmbeddedRunner, RunnerSupervisor};
use super::serve::launch::ServeLauncher;
use super::serve::select::{CliProbe, SelectedCli};
use super::serve::supervisor::Supervisor;
use super::settings::Settings;
use super::stop::Stop;
use super::warnings::WarningSink;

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
    /// The runner's paths, if this run could create its private folder.
    pub runner: Option<RunnerInputs>,
}

/// Runtime dependencies of the Connect command.
pub struct Services<'a> {
    /// Exchange HTTP adapter.
    pub exchange: &'a dyn Exchange,
    /// WebSocket and HTTP/2 machine role.
    pub machine: &'a dyn Machine,
    /// Bind the fixed HTTP origin used by local tools.
    pub origin: &'a dyn OriginBinder,
    /// Launcher for each serve process.
    pub launcher: &'a dyn ServeLauncher,
    /// Probe for an installed checkout CLI.
    pub probe: &'a dyn CliProbe,
    /// Embedded agent runner implementation.
    pub runner: &'a dyn EmbeddedRunner,
    /// Write the MCP file before the agent runner starts.
    pub mcp: &'a dyn McpFile,
    /// Git reader for branch changes.
    pub checkout_reader: Arc<dyn CheckoutReader>,
    /// Wait for another attempt to exchange or open a socket.
    pub link_pause: &'a dyn Pause,
    /// Wait for another serve start.
    pub serve_pause: &'a dyn Pause,
    /// Wait for another runner start.
    pub runner_pause: &'a dyn Pause,
    /// Wait before each read of the checkout's branch.
    pub branch_pause: &'a dyn Pause,
    /// Random part of each link retry delay.
    pub jitter: &'a dyn Jitter,
    /// Switch tracing to the reporter with the link token after the exchange.
    pub warnings: WarningSink,
}

/// Runs the prepared command with injected runtime services and output.
#[async_trait]
pub trait ConnectRun: Send + Sync {
    /// Run until the host ends the link, a signal arrives, or an exchange fails.
    /// Before returning, end each agent process that still runs and wait for its exit.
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
        let status = tokio::select! {
            biased;
            _ = stop.forced.cancelled() => 0,
            status = self.session(prepared, lines, stop, &output) => status,
        };
        self.runner.force_stop_agents().await;
        status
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
        let Some(forwarding) = stop
            .requested
            .run_until_cancelled(Forwarding::start(self.origin, lines, self.warnings.clone()))
            .await
        else {
            return 0;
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
        let output = LinkOutput::new(
            output.clone(),
            lines.style.clone(),
            redactor,
            answer.target.link_token(),
        );
        self.warnings.replace(output.reporter.clone());
        self.connected(prepared, &answer, &output, stop, backoff, &forwarding)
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
        output: &LinkOutput,
        stop: &Stop,
        backoff: Backoff,
        forwarding: &Forwarding,
    ) {
        let checkout = &prepared.checkout;
        let reporter = &output.reporter;
        let board = StatusBoard::new(ServeState::Starting, checkout.branch.wire());
        let lines = reporter.lines();
        let session_stop = CancellationToken::new();
        let runner_done = CancellationToken::new();
        let serve_done = CancellationToken::new();
        let channels = Arc::new(ChannelSlot::default());
        let supervisor = Supervisor {
            launcher: self.launcher,
            probe: self.probe,
            bundled: &prepared.bundled,
            pause: self.serve_pause,
            checkout,
            host_origin: &answer.host_origin,
            publish: &|state| board.set_serve(state),
            address: &forwarding.upstream,
            reporter,
        };
        let link = Link {
            machine: self.machine,
            board: &board,
            address: &forwarding.upstream,
            lines,
            stop,
            session_stop: &session_stop,
            serve_done: &serve_done,
            runner: channels.clone(),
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
            self.branch_pause,
            lines,
            &session_stop,
        );
        let runner = async {
            if let (Some(inputs), Some(filter)) = (&prepared.runner, &output.runner_filter) {
                let connector = Arc::new(LinkConnector {
                    channels,
                    reporter: reporter.clone(),
                    announced: Arc::default(),
                });
                let runner = RunnerSupervisor {
                    runner: self.runner,
                    filter,
                    mcp: self.mcp,
                    pause: self.runner_pause,
                    reporter,
                };
                runner
                    .run(
                        prepared,
                        inputs,
                        forwarding.address(),
                        connector,
                        &session_stop,
                    )
                    .await;
            } else {
                session_stop.cancelled().await;
            }
            runner_done.cancel();
        };
        let serve = async {
            supervisor.run(&runner_done).await;
            serve_done.cancel();
        };
        tokio::join!(link.run(answer, backoff, &retry), runner, serve, watch);
    }
}
