//! The log events of one capture, as plain field lists.

use mokly_test_support::capture::Trace;
use tracing::Level;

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
