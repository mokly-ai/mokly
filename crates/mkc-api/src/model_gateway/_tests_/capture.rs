//! The log events and spans of one capture, as plain field lists, and a
//! runtime whose blocking threads log to the capture.

#![allow(clippy::unwrap_used)]

use std::cell::RefCell;

use mokly_test_support::capture::Trace;
use tokio::runtime::{Builder, Runtime};
use tracing::Level;
use tracing::dispatcher::DefaultGuard;

thread_local! {
    /// The capture that a thread of a traced runtime logs to.
    static CAPTURE: RefCell<Option<DefaultGuard>> = const { RefCell::new(None) };
}

/// A current-thread runtime whose blocking pool threads log to `trace`.
///
/// Run its futures inside `trace.in_scope`, so that the calling thread logs
/// to `trace` too.
pub(super) fn traced_runtime(trace: &Trace) -> Runtime {
    let dispatcher = trace.dispatcher();
    Builder::new_current_thread()
        .enable_all()
        .on_thread_start(move || {
            CAPTURE.with(|capture| {
                *capture.borrow_mut() = Some(tracing::dispatcher::set_default(&dispatcher));
            });
        })
        .on_thread_stop(|| {
            CAPTURE.with(|capture| {
                capture.borrow_mut().take();
            });
        })
        .build()
        .unwrap()
}

/// The fields of each error event, in the order of the events.
pub(super) fn error_events(trace: &Trace) -> Vec<Vec<(String, String)>> {
    trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::ERROR)
        .map(|event| event.fields)
        .collect()
}

/// The owned fields of one expected event.
pub(super) fn fields(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
    pairs
        .iter()
        .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
        .collect()
}

/// Whether a field of any captured event, at any level, holds `text`.
pub(super) fn logged(trace: &Trace, text: &str) -> bool {
    trace
        .events()
        .iter()
        .any(|event| event.fields.iter().any(|(_, value)| value.contains(text)))
}

/// Whether a field of any captured span holds `text`.
pub(super) fn spanned(trace: &Trace, text: &str) -> bool {
    trace
        .spans()
        .iter()
        .any(|span| span.fields.values().any(|value| value.contains(text)))
}
