//! Run the Connect lifecycle on its own thread with injected services.

use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use async_trait::async_trait;
use mokly_cli::connect::backoff::TokioPause;
use mokly_cli::connect::exchange::HttpExchange;
use mokly_cli::connect::lifecycle::{CommandLifecycle, Lifecycle};
use mokly_cli::connect::lines::Reporter;
use mokly_cli::connect::origin::LoopbackOrigin;
use mokly_cli::connect::run::{Prepared, Services};
use mokly_cli::connect::runner::mcp::SystemMcpFile;
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_cli::connect::signals::SignalSource;
use mokly_cli::connect::warnings::WarningSink;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::machine::LinkMachine;
use mokly_link::socket::{LinkEnd, Lost};
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use tokio::sync::{mpsc, oneshot};
use tokio_util::sync::CancellationToken;

use super::doubles::{BranchSource, LowJitter, NoCheckoutCli, Recorded};
use super::serve_double::{Launch, Started};

/// Record the force-stopped agent and the state of the run folder.
#[derive(Default)]
pub(super) struct AgentDrop {
    dropped: AtomicBool,
    run_folder_existed: AtomicBool,
}

/// Keep an agent active and hold the runner's graceful stop.
pub(super) struct HeldRunner {
    /// Report when the agent starts.
    pub(super) started: mpsc::UnboundedSender<()>,
    /// Report when the runner waits for the test to release shutdown.
    pub(super) stopping: mpsc::UnboundedSender<oneshot::Sender<()>>,
    /// Report when the force stop waits for the test to release the agent.
    pub(super) force_stopping: mpsc::UnboundedSender<oneshot::Sender<()>>,
    /// Notify the runner when the command receives the second signal.
    pub(super) second_delivered: CancellationToken,
    /// Report if the runner still waits for release after the second signal.
    pub(super) still_stopping: CancellationToken,
    /// Record the agent's force stop.
    pub(super) agent_drop: Arc<AgentDrop>,
    /// Locate the private run folder when the agent ends.
    pub(super) run_folder: PathBuf,
}

#[async_trait]
impl EmbeddedRunner for HeldRunner {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        let _ = self.started.send(());
        shutdown.await;
        let (release, mut wait) = oneshot::channel();
        let _ = self.stopping.send(release);
        tokio::select! {
            _ = &mut wait => {}
            _ = self.second_delivered.cancelled() => {
                self.still_stopping.cancel();
                let _ = wait.await;
            }
        }
        Ok(())
    }

    async fn force_stop_agents(&self) {
        let (release, wait) = oneshot::channel();
        let _ = self.force_stopping.send(release);
        let _ = wait.await;
        let run_folder_existed = self.run_folder.try_exists().unwrap();
        self.agent_drop
            .run_folder_existed
            .store(run_folder_existed, Ordering::Relaxed);
        self.agent_drop.dropped.store(true, Ordering::Release);
    }

    async fn force_stop_agents_for_restart(&self) {}
}

/// Find the run folder owned by the prepared runner.
pub(super) fn run_folder(inputs: &Prepared) -> &Path {
    inputs.runner.as_ref().unwrap().state_file.parent().unwrap()
}

/// Check that a forced stop dropped the link without a close code.
///
/// The host sees the end of the stream, or a reset. The kernel sends a reset
/// when Connect drops the socket with a host frame that it has not read, such
/// as the HTTP/2 `SETTINGS` acknowledgement.
#[track_caller]
pub(super) fn assert_forced_end(ended: LinkEnd) {
    assert!(
        matches!(
            ended,
            LinkEnd::Lost(
                Lost::Ended
                    | Lost::Io {
                        kind: ErrorKind::ConnectionReset
                    }
            )
        ),
        "expected the forced end of the socket: {ended:?}"
    );
}

/// The command result and the agent end observed at the time it returned.
#[derive(Debug, Eq, PartialEq)]
pub(super) struct Finished {
    /// Connect's exit status.
    pub(super) status: u8,
    /// Whether the agent ended through the force stop.
    pub(super) agent_dropped: bool,
    /// Whether the run folder still existed when the agent ended.
    pub(super) run_folder_existed_at_drop: bool,
}

/// Controls and observations for a lifecycle running on a test thread.
pub(super) struct RunningLifecycle {
    /// Observe serve starts and control its stop.
    pub(super) starts: mpsc::UnboundedReceiver<Started>,
    /// Read the command's output.
    pub(super) output: Arc<Recorded>,
    /// Receive the command result and the recorded agent end.
    pub(super) finished: oneshot::Receiver<Finished>,
    /// Join the thread after the command returns.
    pub(super) thread: JoinHandle<()>,
}

impl RunningLifecycle {
    /// Start the real lifecycle with the test host and doubles.
    pub(super) fn start(
        prepared: Prepared,
        runner: Arc<dyn EmbeddedRunner>,
        source: Box<dyn SignalSource>,
        agent_drop: Arc<AgentDrop>,
    ) -> Self {
        let (launcher, starts) = mpsc::unbounded_channel();
        let (report, finished) = oneshot::channel();
        let output = Arc::new(Recorded::default());
        let recorded = output.clone();
        let thread = thread::spawn(move || {
            let style = Style {
                mode: Mode::Plain,
                color: false,
                ascii: true,
                columns: 80,
            };
            let redactor = Redactor::default().with_secret(Some(prepared.settings.code.expose()));
            let warnings = WarningSink::new(Arc::new(Reporter::new(
                recorded.clone(),
                style.clone(),
                redactor.clone(),
            )));
            let command = Services {
                exchange: &HttpExchange::new(Duration::from_secs(10)).unwrap(),
                machine: &LinkMachine,
                origin: &LoopbackOrigin,
                launcher: &Launch(launcher),
                probe: &NoCheckoutCli,
                runner: runner.as_ref(),
                mcp: &SystemMcpFile,
                checkout_reader: Arc::new(BranchSource(Mutex::new((
                    prepared.checkout.head_contents.clone().unwrap(),
                    prepared.checkout.branch.clone(),
                )))),
                link_pause: &TokioPause,
                serve_pause: &TokioPause,
                runner_pause: &TokioPause,
                branch_pause: &TokioPause,
                jitter: &LowJitter,
                warnings: warnings.clone(),
            };
            let lifecycle: &dyn Lifecycle = &CommandLifecycle {
                command: &command,
                signals: source.as_ref(),
                warnings,
            };
            let status = lifecycle.run(prepared, &style, &redactor, recorded);
            let agent_dropped = agent_drop.dropped.load(Ordering::Acquire);
            let run_folder_existed_at_drop = agent_drop.run_folder_existed.load(Ordering::Relaxed);
            let _ = report.send(Finished {
                status,
                agent_dropped,
                run_folder_existed_at_drop,
            });
        });
        Self {
            starts,
            output,
            finished,
            thread,
        }
    }
}
