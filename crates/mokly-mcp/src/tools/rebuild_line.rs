//! The line for the newest rebuild after a list or picture.

use mokly_model::build_state::{BuildStateV1, FailedRebuild, RebuildState};

use super::diagnostic_text;

/// Give a line when the newest rebuild failed or has not finished.
pub(super) fn text(state: &BuildStateV1) -> Option<String> {
    let rebuild = state.rebuild?;
    let number = rebuild.number;
    match rebuild.state {
        RebuildState::Waiting | RebuildState::Running => Some(format!(
            "Serve's rebuild {number} has not finished, so this can show the catalogue before the newest edit. Call build_errors to wait for it."
        )),
        RebuildState::Failed => Some(failed_line(number, state.failed_rebuild.as_ref())),
        RebuildState::Succeeded => None,
    }
}

fn failed_line(number: u64, failure: Option<&FailedRebuild>) -> String {
    let mut text = format!(
        "Serve's newest rebuild {number} failed, so this shows the last good catalogue. Call build_errors for each error."
    );
    let diagnostic = failure
        .filter(|failed| failed.number == number)
        .and_then(|failed| failed.diagnostics.first());
    if let Some(diagnostic) = diagnostic {
        let line = diagnostic.text.lines().next().unwrap_or_default();
        text.push_str(" The first error: ");
        text.push_str(&diagnostic_text::bounded(line));
    }
    text
}
