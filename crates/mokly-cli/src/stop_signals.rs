//! The console signals that stop Serve and the code prompt of sign-in.

use std::io;

#[cfg(unix)]
use tokio::signal::unix::{Signal, SignalKind, signal};
#[cfg(windows)]
use tokio::signal::windows::{CtrlC, ctrl_c};

/// Registered stop signals. Tokio keeps their handlers until the process ends, so a
/// command that drops this value must not wait for anything afterwards.
pub(super) struct StopSignals {
    #[cfg(unix)]
    interrupt: Signal,
    #[cfg(unix)]
    terminate: Signal,
    #[cfg(unix)]
    hangup: Signal,
    #[cfg(windows)]
    interrupt: CtrlC,
}

impl StopSignals {
    /// Replace the default action of each signal. A signal counts from this call on,
    /// also when nothing receives it yet.
    pub(super) fn register() -> io::Result<Self> {
        Ok(Self {
            #[cfg(unix)]
            interrupt: signal(SignalKind::interrupt())?,
            #[cfg(unix)]
            terminate: signal(SignalKind::terminate())?,
            #[cfg(unix)]
            hangup: signal(SignalKind::hangup())?,
            #[cfg(windows)]
            interrupt: ctrl_c()?,
        })
    }

    /// Wait for the next stop signal, or return `None` when no more can arrive.
    pub(super) async fn recv(&mut self) -> Option<()> {
        #[cfg(unix)]
        {
            tokio::select! {
                stop = self.interrupt.recv() => stop,
                stop = self.terminate.recv() => stop,
                stop = self.hangup.recv() => stop,
            }
        }
        #[cfg(windows)]
        {
            self.interrupt.recv().await
        }
    }
}
