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
    let mut signals = StopSignals::register()?;
    Ok(tokio::spawn(async move {
        while signals.recv().await.is_some() {
            stop.send_replace(true);
        }
    }))
}
