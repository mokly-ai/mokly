//! The JSON text of `build_errors`, within the bound of one answer.

use mokly_model::build_state::{BuildDiagnostic, BuildStateV1, FailedView, PendingView, Rebuild};
use serde::Serialize;

use super::answer_size::{self, AnswerSize};

const HINT: &str = "Fix the errors of this answer, then call build_errors again.";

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
pub(super) fn text(state: &BuildStateV1, settled: bool) -> Result<String, serde_json::Error> {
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
    let total = diagnostics.len() + state.failed_views.len() + state.pending_views.len();
    let mut cut = BuildErrorAnswer {
        failed_rebuild: answer.failed_rebuild.map(|failed| FailedRebuildAnswer {
            diagnostics: &[],
            ..failed
        }),
        failed_views: &[],
        pending_views: &[],
        omitted: Some(total),
        hint: Some(HINT),
        ..answer
    };
    let mut size = AnswerSize::new(&serde_json::to_string(&cut)?, total);
    if let Some(failed) = &mut cut.failed_rebuild {
        failed.diagnostics = size.keep(diagnostics)?;
    }
    cut.failed_views = size.keep(&state.failed_views)?;
    cut.pending_views = size.keep(&state.pending_views)?;
    cut.omitted = Some(size.omitted());
    serde_json::to_string(&cut)
}
