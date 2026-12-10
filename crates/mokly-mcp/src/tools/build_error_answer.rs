//! The JSON text of `build_errors`, within the bound of one answer.

use std::borrow::Cow;

use mokly_model::build_state::{BuildDiagnostic, BuildStateV1, FailedView, PendingView, Rebuild};
use serde::Serialize;

use super::answer_size::{self, AnswerSize};
use super::diagnostic_text;

const ERRORS_HINT: &str = "Fix the errors of this answer, then call build_errors again.";
const STRICT_BUILD_HINT: &str = "The first error of serve does not fit in this answer. To check the catalogue, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores.";
const PENDING_HINT: &str =
    "More views wait for their first render. Call build_errors again to wait for them.";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BuildErrorAnswer<'a> {
    settled: bool,
    revision: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    rebuild: Option<Rebuild>,
    #[serde(skip_serializing_if = "Option::is_none")]
    failed_rebuild: Option<FailedRebuildAnswer<'a>>,
    failed_views: &'a [FailedView],
    pending_views: &'a [PendingView],
    #[serde(skip_serializing_if = "Option::is_none")]
    omitted: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    hint: Option<&'static str>,
}

#[derive(Serialize)]
struct FailedRebuildAnswer<'a> {
    number: u64,
    diagnostics: &'a [BuildDiagnostic],
}

/// Encode the latest state. A cut answer keeps whole items in order, across
/// rebuild diagnostics, failed views and pending views.
pub(super) fn text(mut state: BuildStateV1, settled: bool) -> Result<String, serde_json::Error> {
    let rebuild_diagnostics = state
        .failed_rebuild
        .iter_mut()
        .flat_map(|failed| &mut failed.diagnostics);
    let view_diagnostics = state
        .failed_views
        .iter_mut()
        .flat_map(|view| &mut view.diagnostics);
    for diagnostic in rebuild_diagnostics.chain(view_diagnostics) {
        if let Cow::Owned(text) = diagnostic_text::bounded(&diagnostic.text) {
            diagnostic.text = text;
        }
    }
    let diagnostics = state
        .failed_rebuild
        .as_ref()
        .map_or(&[][..], |failed| failed.diagnostics.as_slice());
    let answer = BuildErrorAnswer {
        settled,
        revision: state.revision,
        rebuild: state.rebuild,
        failed_rebuild: state
            .failed_rebuild
            .as_ref()
            .map(|failed| FailedRebuildAnswer {
                number: failed.number,
                diagnostics,
            }),
        failed_views: &state.failed_views,
        pending_views: &state.pending_views,
        omitted: None,
        hint: None,
    };
    let whole = serde_json::to_string(&answer)?;
    if answer_size::fits(&whole) {
        return Ok(whole);
    }
    let pending = state.pending_views.len();
    let mut cut = BuildErrorAnswer {
        pending_views: &[],
        omitted: Some(pending),
        hint: Some(PENDING_HINT),
        ..answer
    };
    let empty_pending = serde_json::to_string(&cut)?;
    if answer_size::fits(&empty_pending) {
        let mut size = AnswerSize::new(&empty_pending, pending);
        cut.pending_views = size.keep(&state.pending_views)?;
        cut.omitted = Some(size.omitted());
        return serde_json::to_string(&cut);
    }

    let total = diagnostics.len() + state.failed_views.len() + pending;
    cut.omitted = Some(total);
    cut.hint = Some(ERRORS_HINT);
    cut.failed_views = &[];
    if let Some(failed) = &mut cut.failed_rebuild {
        failed.diagnostics = &[];
    }
    let mut size = AnswerSize::new(&serde_json::to_string(&cut)?, total);
    let (diagnostics, failed_views) = error_prefix(diagnostics, &state.failed_views);
    if let Some(failed) = &mut cut.failed_rebuild {
        failed.diagnostics = size.keep(diagnostics)?;
    }
    cut.failed_views = size.keep(failed_views)?;
    let omitted = size.omitted();
    cut.omitted = Some(omitted);
    if omitted == total {
        cut.hint = Some(STRICT_BUILD_HINT);
    }
    serde_json::to_string(&cut)
}

/// Reserve at least one omitted error when using the hint for omitted errors.
fn error_prefix<'a>(
    diagnostics: &'a [BuildDiagnostic],
    views: &'a [FailedView],
) -> (&'a [BuildDiagnostic], &'a [FailedView]) {
    match views.split_last() {
        Some((_, earlier)) => (diagnostics, earlier),
        None => (&diagnostics[..diagnostics.len().saturating_sub(1)], &[]),
    }
}
