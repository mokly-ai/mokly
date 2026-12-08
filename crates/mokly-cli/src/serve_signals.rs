//! Persistent signal handlers and the lifeline turn every stop source into one stop request.

use std::io;

use tokio::sync::watch;
use tokio::task::JoinHandle;

use crate::serve_lifeline::{self, Lifeline};

/// Start the watch of the lifeline when Serve has one, and install the console signals.
pub(super) fn install(stop: watch::Sender<bool>, lifeline: Lifeline) -> io::Result<JoinHandle<()>> {
    #[cfg(unix)]
    {
        serve_lifeline::start(lifeline, Box::new(serve_lifeline::UnixStdin), stop.clone())?;
        let mut interrupt =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::interrupt())?;
        let mut terminate =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
        let mut hangup = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::hangup())?;
        Ok(tokio::spawn(async move {
            loop {
                tokio::select! { _ = interrupt.recv() => {}, _ = terminate.recv() => {}, _ = hangup.recv() => {} }
                stop.send_replace(true);
            }
        }))
    }
    #[cfg(not(unix))]
    {
        serve_lifeline::start(lifeline, stop.clone())?;
        Ok(tokio::spawn(async move {
            while tokio::signal::ctrl_c().await.is_ok() {
                stop.send_replace(true);
            }
        }))
    }
}
