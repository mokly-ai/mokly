//! Run the Connect lifecycle on its own thread with controlled signals.

use std::future::pending;
use std::io;
use std::path::PathBuf;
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
use mokly_cli::connect::signals::{SignalSource, StopSignals};
use mokly_cli::connect::warnings::WarningSink;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::machine::LinkMachine;
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use tokio::sync::{mpsc, oneshot};
use tokio_util::sync::CancellationToken;

use super::doubles::{BranchSource, LowJitter, NoCheckoutCli, Recorded};
use super::serve_double::{Launch, Started};

/// Record the detached agent task's drop and the state of the run folder.
#[derive(Default)]
pub(super) struct AgentDrop {
    dropped: AtomicBool,
    run_folder_existed: AtomicBool,
}

struct AgentGuard {
    record: Arc<AgentDrop>,
    run_folder: PathBuf,
}

impl Drop for AgentGuard {
    fn drop(&mut self) {
        let run_folder_existed = self.run_folder.try_exists().unwrap();
        self.record
            .run_folder_existed
            .store(run_folder_existed, Ordering::Relaxed);
        self.record.dropped.store(true, Ordering::Release);
    }
}

/// Keep a detached agent alive and hold the runner's graceful stop.
pub(super) struct HeldRunner {
    /// Report when the detached agent task starts.
    pub(super) started: mpsc::UnboundedSender<()>,
    /// Report when the runner waits for the test to release shutdown.
    pub(super) stopping: mpsc::UnboundedSender<oneshot::Sender<()>>,
    /// Notify the runner when the command receives the second signal.
    pub(super) second_delivered: CancellationToken,
    /// Report if the runner still waits for release after the second signal.
    pub(super) still_stopping: CancellationToken,
    /// Record the agent guard's drop.
    pub(super) agent_drop: Arc<AgentDrop>,
}

#[async_trait]
impl EmbeddedRunner for HeldRunner {
    async fn run(
        &self,
        settings: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        let guard = AgentGuard {
            record: self.agent_drop.clone(),
            run_folder: settings.runner.state_file.parent().unwrap().to_owned(),
        };
        let started = self.started.clone();
        drop(tokio::spawn(async move {
            let _guard = guard;
            let _ = started.send(());
            pending::<()>().await;
        }));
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
}

struct ControlledSignals(Mutex<Option<ChannelSignals>>);

impl SignalSource for ControlledSignals {
    fn open(&self) -> io::Result<Box<dyn StopSignals>> {
        match self.0.lock().unwrap().take() {
            Some(signals) => Ok(Box::new(signals)),
            None => Err(io::Error::other("The test signal source is already open.")),
        }
    }
}

struct ChannelSignals {
    receive: mpsc::UnboundedReceiver<()>,
    saw_first: bool,
    second_delivered: CancellationToken,
}

#[async_trait]
impl StopSignals for ChannelSignals {
    async fn next(&mut self) -> bool {
        let received = self.receive.recv().await.is_some();
        if received && self.saw_first {
            self.second_delivered.cancel();
        }
        self.saw_first |= received;
        received
    }
}

/// The command result and the agent drop observed at the time it returned.
#[derive(Debug, Eq, PartialEq)]
pub(super) struct Finished {
    /// Connect's exit status.
    pub(super) status: u8,
    /// Whether the agent task was dropped when Connect returned.
    pub(super) agent_dropped: bool,
    /// Whether the run folder still existed when the agent task dropped.
    pub(super) run_folder_existed_at_drop: bool,
}

/// Controls and observations for a lifecycle running on a test thread.
pub(super) struct RunningLifecycle {
    /// Deliver stop signals to the command.
    pub(super) signals: mpsc::UnboundedSender<()>,
    /// Observe serve starts and control its stop.
    pub(super) starts: mpsc::UnboundedReceiver<Started>,
    /// Read the command's output.
    pub(super) output: Arc<Recorded>,
    /// Receive the command result and the recorded agent drop.
    pub(super) finished: oneshot::Receiver<Finished>,
    /// Join the thread after the command returns.
    pub(super) thread: JoinHandle<()>,
}

impl RunningLifecycle {
    /// Start the real lifecycle with the test host and doubles.
    pub(super) fn start(
        prepared: Prepared,
        runner: Arc<dyn EmbeddedRunner>,
        second_delivered: CancellationToken,
        agent_drop: Arc<AgentDrop>,
    ) -> Self {
        let (signals, receive) = mpsc::unbounded_channel();
        let source = ControlledSignals(Mutex::new(Some(ChannelSignals {
            receive,
            saw_first: false,
            second_delivered,
        })));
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
                jitter: &LowJitter,
                warnings: warnings.clone(),
            };
            let lifecycle: &dyn Lifecycle = &CommandLifecycle {
                command: &command,
                signals: &source,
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
            signals,
            starts,
            output,
            finished,
            thread,
        }
    }
}
