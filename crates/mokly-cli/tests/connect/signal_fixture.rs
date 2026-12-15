//! Control signal delivery, the clock, and a blocked command thread.

use std::future::pending;
use std::io;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mokly_cli::connect::runner::supervisor::EmbeddedRunner;
use mokly_cli::connect::signals::{SignalSource, StopSignals};
use mokly_sidecar::workers::Clock;
use runner_core::{Connector, Error, HelperCommands, OutputFilter, Settings, Shutdown};
use tokio::sync::{mpsc, oneshot};
use tokio_util::sync::CancellationToken;

/// Deliver the times that a test sends and report when Connect reads them.
pub(super) struct ControlledSignals(Mutex<Option<ChannelSignals>>);

impl ControlledSignals {
    /// Create the source, the sender, and the receiver that observes deliveries.
    pub(super) fn channel(
        second_delivered: CancellationToken,
    ) -> (
        Self,
        mpsc::UnboundedSender<u64>,
        mpsc::UnboundedReceiver<u64>,
    ) {
        let (signals, receive) = mpsc::unbounded_channel();
        let (observed, deliveries) = mpsc::unbounded_channel();
        let source = Self(Mutex::new(Some(ChannelSignals {
            receive,
            observed,
            saw_first: false,
            second_delivered,
        })));
        (source, signals, deliveries)
    }
}

impl SignalSource for ControlledSignals {
    fn open(&self) -> io::Result<Box<dyn StopSignals>> {
        match self.0.lock().unwrap().take() {
            Some(signals) => Ok(Box::new(signals)),
            None => Err(io::Error::other("The test signal source is already open.")),
        }
    }
}

/// Fail to open, as when the command cannot register its signal handlers.
pub(super) struct UnavailableSignals;

impl SignalSource for UnavailableSignals {
    fn open(&self) -> io::Result<Box<dyn StopSignals>> {
        Err(io::Error::other("The test signal source cannot open."))
    }
}

struct ChannelSignals {
    receive: mpsc::UnboundedReceiver<u64>,
    observed: mpsc::UnboundedSender<u64>,
    saw_first: bool,
    second_delivered: CancellationToken,
}

#[async_trait]
impl StopSignals for ChannelSignals {
    async fn next(&mut self) -> Option<u64> {
        let delivered = self.receive.recv().await?;
        if self.saw_first {
            self.second_delivered.cancel();
        }
        self.saw_first = true;
        let _ = self.observed.send(delivered);
        Some(delivered)
    }
}

/// Report each read of the time set by the test.
pub(super) struct ObservedClock {
    now: AtomicU64,
    reads: mpsc::UnboundedSender<u64>,
}

impl ObservedClock {
    /// Start at zero and return the receiver for clock reads.
    pub(super) fn new() -> (Self, mpsc::UnboundedReceiver<u64>) {
        let (reads, observed) = mpsc::unbounded_channel();
        (
            Self {
                now: AtomicU64::new(0),
                reads,
            },
            observed,
        )
    }

    /// Set the time returned by the next read.
    pub(super) fn set(&self, now: u64) {
        self.now.store(now, Ordering::SeqCst);
    }
}

impl Clock for ObservedClock {
    fn now_ms(&self) -> u64 {
        let now = self.now.load(Ordering::SeqCst);
        let _ = self.reads.send(now);
        now
    }
}

/// Control when the runner blocks the command thread and when it releases it.
pub(super) struct BlockControl {
    /// Start the block after the host can use the link.
    pub(super) start: oneshot::Sender<()>,
    /// Observe that the command can no longer poll the signals.
    pub(super) blocked: oneshot::Receiver<()>,
    /// Release the command thread while keeping graceful shutdown held.
    pub(super) release: Sender<()>,
}

struct CommandBlock {
    start: oneshot::Receiver<()>,
    blocked: oneshot::Sender<()>,
    release: Receiver<()>,
}

/// Block the command thread, then hold graceful shutdown until the forced stop.
pub(super) struct BlockingRunner(Mutex<Option<CommandBlock>>);

impl BlockingRunner {
    /// Create the runner and the control for its block.
    pub(super) fn new() -> (Self, BlockControl) {
        let (start, wait_to_start) = oneshot::channel();
        let (report_blocked, blocked) = oneshot::channel();
        let (release, wait_for_release) = channel();
        (
            Self(Mutex::new(Some(CommandBlock {
                start: wait_to_start,
                blocked: report_blocked,
                release: wait_for_release,
            }))),
            BlockControl {
                start,
                blocked,
                release,
            },
        )
    }
}

#[async_trait]
impl EmbeddedRunner for BlockingRunner {
    async fn run(
        &self,
        _: Settings,
        _: Arc<dyn Connector>,
        _: HelperCommands,
        _: Arc<OutputFilter>,
        shutdown: Shutdown,
    ) -> Result<(), Error> {
        let block = self.0.lock().unwrap().take().unwrap();
        let hold_stop = if block.start.await.is_ok() {
            let _ = block.blocked.send(());
            block.release.recv().is_ok()
        } else {
            false
        };
        shutdown.await;
        if hold_stop {
            pending::<()>().await;
        }
        Ok(())
    }

    async fn force_stop_agents(&self) {}

    async fn force_stop_agents_for_restart(&self) {}
}
