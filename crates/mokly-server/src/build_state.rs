//! The build state route: the newest rebuild and the render results of the current
//! catalogue, in one answer.

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use mokly_model::build_state::{BuildStateV1, FailedView, PendingView};
use mokly_model::{canonical, versions};

use crate::application::Application;
use crate::backend::RenderState;
use crate::json_delivery::JsonBody;
use crate::rebuilds::RebuildRecord;
use crate::response;
use crate::snapshot::Snapshot;

/// Answer the current build state with its own gzip negotiation.
pub(crate) async fn route(app: &Application, headers: &HeaderMap) -> Response {
    let record = app.rebuilds.record();
    let snapshot = app.publications.current();
    match canonical::to_string(&project(record, &snapshot)) {
        Ok(text) => {
            JsonBody::Whole(text.into_bytes().into())
                .temporary_response(headers)
                .await
        }
        Err(error) => {
            tracing::error!(%error, "could not encode the build state");
            response::error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "state-failed",
                "The build state could not be read. Try again.",
            )
        }
    }
}

/// The build state of `snapshot`. The caller reads `record` before it reads the
/// snapshot: a rebuild publishes its catalogue before it ends, so a finished rebuild
/// in the record always comes with its own catalogue or a later one.
pub fn project(record: RebuildRecord, snapshot: &Snapshot) -> BuildStateV1 {
    let mut pending_views = Vec::new();
    let mut failed_views = Vec::new();
    for route in &snapshot.routes {
        match snapshot.documents.render_state(&route.route) {
            Some(RenderState::Pending) if !snapshot.completed.contains_key(&route.route) => {
                pending_views.push(PendingView {
                    path: route.path.clone(),
                    viewport: route.viewport,
                    color_scheme: route.color_scheme,
                });
            }
            Some(RenderState::Failed(diagnostics)) => failed_views.push(FailedView {
                path: route.path.clone(),
                viewport: route.viewport,
                color_scheme: route.color_scheme,
                diagnostics: diagnostics.to_vec(),
            }),
            _ => {}
        }
    }
    BuildStateV1 {
        schema_version: versions::BUILD_STATE,
        revision: snapshot.index.revision,
        rebuild: record.rebuild,
        failed_rebuild: record.failed,
        pending_views,
        failed_views,
    }
}

#[cfg(test)]
#[path = "_tests_/build_state_tests.rs"]
mod build_state_tests;
