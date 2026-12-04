//! Receive the terminal signals that stop Connect.

use std::io;

use async_trait::async_trait;
use tokio::signal::unix::{Signal, SignalKind, signal};

/// Deliver stop signals to one command run.
#[async_trait]
pub trait StopSignals: Send {
    /// Wait for a stop signal. A false result means the source ended.
    async fn next(&mut self) -> bool;
}

/// Open the signal source inside the command's runtime.
pub trait SignalSource: Send + Sync {
    /// Return the stream of signals for this run.
    fn open(&self) -> io::Result<Box<dyn StopSignals>>;
}

/// Listen for the Unix signals that stop the command.
pub struct SystemSignals;

impl SignalSource for SystemSignals {
    fn open(&self) -> io::Result<Box<dyn StopSignals>> {
        Ok(Box::new(TerminalSignals {
            interrupt: signal(SignalKind::interrupt())?,
            terminate: signal(SignalKind::terminate())?,
            hangup: signal(SignalKind::hangup())?,
        }))
    }
}

struct TerminalSignals {
    interrupt: Signal,
    terminate: Signal,
    hangup: Signal,
}

#[async_trait]
impl StopSignals for TerminalSignals {
    async fn next(&mut self) -> bool {
        tokio::select! {
            event = self.interrupt.recv() => event.is_some(),
            event = self.terminate.recv() => event.is_some(),
            event = self.hangup.recv() => event.is_some(),
        }
    }
}
