//! Mocked base sides: no read, reads in order, or one read held until released.

use std::path::PathBuf;
use std::sync::mpsc::{Receiver, Sender};
use std::sync::{Arc, Mutex};

use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use unimock::{MockFn, Unimock, matching};

use super::comparison_details_support::{catalogue, usage};

/// The base reads of one fixture, in the order the projection made them.
#[derive(Clone, Default)]
pub(super) struct Reads(pub(super) Arc<Mutex<Vec<String>>>);

impl Reads {
    pub(super) fn routes(&self) -> Vec<String> {
        self.0.lock().unwrap().clone()
    }
}

/// A base side that allows no usage read.
pub(super) fn unread() -> Unimock {
    Unimock::new(
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
    )
}

/// The base side answers each read with `{path} before`, or fails the listed routes.
pub(super) fn reading(reads: Reads, failing: &'static [&'static str]) -> Unimock {
    holding(reads, failing, None)
}

/// A base read that signals its start and waits for the test's release.
///
/// The read takes the start sender, so the start wait fails when the held task
/// ends without the read. The release wait ends when the test drops its release
/// sender, also when the test panics.
pub(super) struct Hold {
    pub(super) route: String,
    pub(super) started: Arc<Mutex<Option<Sender<()>>>>,
    pub(super) release: Mutex<Receiver<()>>,
}

/// Drops the start sender of a hold when the held task ends, also in a panic.
pub(super) struct Closes<'a>(pub(super) &'a Mutex<Option<Sender<()>>>);

impl Drop for Closes<'_> {
    fn drop(&mut self) {
        self.0
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take();
    }
}

/// Like `reading`, and the read of the held route waits inside the base side.
pub(super) fn holding(
    reads: Reads,
    failing: &'static [&'static str],
    hold: Option<Hold>,
) -> Unimock {
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::comparison_usage
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                reads.0.lock().unwrap().push(route.to_owned());
                if let Some(hold) = hold.as_ref().filter(|hold| hold.route == route) {
                    if let Some(started) = hold.started.lock().unwrap().take() {
                        let _ = started.send(());
                    }
                    let _ = hold.release.lock().unwrap().recv();
                }
                if failing.contains(&route) {
                    return Err(GraphError::InputsChanged {
                        path: PathBuf::from(route),
                    });
                }
                let path = route.trim_end_matches("/index.desktop.html");
                Ok(Some(usage(&format!("{path} before"))))
            })),
    ))
}
