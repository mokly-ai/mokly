//! Collect Connect's terminal signals on a dedicated thread.

use std::io;
use std::sync::Arc;
use std::thread::{self, JoinHandle};

use async_trait::async_trait;
use mokly_sidecar::workers::Clock;
use signal_hook::consts::{SIGHUP, SIGINT, SIGTERM};
use signal_hook::iterator::{Handle, Signals};
use tokio::sync::mpsc;

/// Deliver stop signals to one command run.
#[async_trait]
pub trait StopSignals: Send {
    /// Wait for the next delivery time in monotonic milliseconds, or `None` at the end.
    async fn next(&mut self) -> Option<u64>;
}

/// Open the signal source before the command's runtime starts.
pub trait SignalSource: Send + Sync {
    /// Return the stream of signals for this run.
    fn open(&self) -> io::Result<Box<dyn StopSignals>>;
}

/// Listen for the Unix signals that stop the command.
pub struct SystemSignals {
    clock: Arc<dyn Clock>,
}

impl SystemSignals {
    /// Use the supplied monotonic clock to record signal delivery times.
    pub fn new(clock: Arc<dyn Clock>) -> Self {
        Self { clock }
    }
}

impl SignalSource for SystemSignals {
    fn open(&self) -> io::Result<Box<dyn StopSignals>> {
        let mut signals = Signals::new([SIGINT, SIGTERM, SIGHUP])?;
        let handle = signals.handle();
        let clock = self.clock.clone();
        let (send, receive) = mpsc::unbounded_channel();
        let listener = match thread::Builder::new()
            .name("mokly-connect-signals".into())
            .spawn(move || {
                for _ in signals.forever() {
                    if send.send(clock.now_ms()).is_err() {
                        break;
                    }
                }
            }) {
            Ok(listener) => listener,
            Err(error) => {
                handle.close();
                return Err(error);
            }
        };
        Ok(Box::new(TerminalSignals {
            receive,
            handle,
            listener: Some(listener),
        }))
    }
}

struct TerminalSignals {
    receive: mpsc::UnboundedReceiver<u64>,
    handle: Handle,
    listener: Option<JoinHandle<()>>,
}

#[async_trait]
impl StopSignals for TerminalSignals {
    async fn next(&mut self) -> Option<u64> {
        self.receive.recv().await
    }
}

impl Drop for TerminalSignals {
    fn drop(&mut self) {
        self.handle.close();
        if let Some(listener) = self.listener.take() {
            let _ = listener.join();
        }
    }
}
