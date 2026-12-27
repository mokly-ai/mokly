//! Persistent signal handlers turn every stop signal into one stop request.

use std::io;

use tokio::sync::watch;
use tokio::task::JoinHandle;

/// Install the console signals. Tokio keeps the handlers until the process ends,
/// so the caller must obey the stop request from then on.
pub(super) fn install(stop: watch::Sender<bool>) -> io::Result<JoinHandle<()>> {
    #[cfg(unix)]
    {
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
        Ok(tokio::spawn(async move {
            while tokio::signal::ctrl_c().await.is_ok() {
                stop.send_replace(true);
            }
        }))
    }
}
