//! The lifeline and the console signals turn every stop source of Serve into one stop request.

use std::io;

use tokio::sync::watch;
use tokio::task::JoinHandle;

use crate::serve_lifeline::{self, Lifeline};
use crate::stop_signals::StopSignals;

/// Start the watch of the lifeline when Serve has one, and install the console signals.
pub(super) fn install(stop: watch::Sender<bool>, lifeline: Lifeline) -> io::Result<JoinHandle<()>> {
    #[cfg(unix)]
    serve_lifeline::start(lifeline, Box::new(serve_lifeline::UnixStdin), stop.clone())?;
    #[cfg(not(unix))]
    serve_lifeline::start(lifeline, stop.clone())?;
    #[cfg(unix)]
    {
        let signals = StopSignals::register()?;
        Ok(tokio::spawn(forward(signals, stop)))
    }
    #[cfg(not(unix))]
    {
        Ok(tokio::spawn(async move {
            if let Ok(signals) = StopSignals::register() {
                forward(signals, stop).await;
            }
        }))
    }
}

async fn forward(mut signals: StopSignals, stop: watch::Sender<bool>) {
    while signals.recv().await.is_some() {
        stop.send_replace(true);
    }
}
