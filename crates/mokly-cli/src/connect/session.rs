//! Run Connect's link and checkout services after the exchange.

use std::sync::Arc;

use mokly_link::machine::StatusBoard;
use mokly_link::wire::exchange::AcceptedExchange;
use mokly_link::wire::status::ServeState;
use tokio_util::sync::CancellationToken;

use super::backoff::{Backoff, Retry};
use super::branch;
use super::checkout::BranchValue;
use super::lines::LinkOutput;
use super::link::Link;
use super::origin::Forwarding;
use super::run::{Prepared, Services};
use super::runner::channel::{ChannelSlot, LinkConnector};
use super::runner::supervisor::RunnerSupervisor;
use super::serve::supervisor::{ServeStatus, Supervisor};
use super::stop::Stop;

impl Services<'_> {
    /// Supervise the link, serve, the runner, and the branch for an accepted exchange.
    pub(super) async fn connected(
        &self,
        prepared: &Prepared,
        answer: &AcceptedExchange,
        output: &LinkOutput,
        stop: &Stop,
        backoff: Backoff,
        forwarding: &Forwarding,
    ) {
        let checkout = &prepared.checkout.local;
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
            publish: &|status| board.set_serve(serve_state(status)),
            launched: &|cli| lines.serve(cli.source, &cli.version),
            restart: None,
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
        let publish_branch = |branch: &BranchValue| {
            if matches!(branch, BranchValue::Invalid(_)) {
                lines.branch_invalid();
            }
            board.set_branch(branch.wire());
        };
        let watch = branch::watch(
            self.checkout_reader.clone(),
            checkout,
            &publish_branch,
            self.branch_pause,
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

/// Map the shared serve state to the Connect link status.
pub(super) fn serve_state(status: ServeStatus<'_>) -> ServeState {
    match status {
        ServeStatus::Starting => ServeState::Starting,
        ServeStatus::Ready { cli, .. } => ServeState::Ready {
            source: cli.source,
            version: cli.version.clone(),
        },
        ServeStatus::Stopped { retry_in_seconds }
        | ServeStatus::Failed {
            retry_in_seconds, ..
        } => ServeState::Stopped { retry_in_seconds },
    }
}
