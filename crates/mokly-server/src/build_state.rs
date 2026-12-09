//! The build state route: the newest rebuild and the render results of the current
//! catalogue, in one answer.

use std::sync::Arc;

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use mokly_model::build_state::{BuildStateV1, FailedView, PendingView};
use mokly_model::{canonical, versions};

use crate::application::Application;
use crate::backend::RenderState;
use crate::json_delivery::JsonBody;
use crate::publication::Publications;
use crate::rebuilds::{RebuildRecord, Rebuilds};
use crate::response;
use crate::snapshot::Snapshot;

/// Answer the current build state with its own gzip negotiation.
pub(crate) async fn route(app: &Application, headers: &HeaderMap) -> Response {
    let (record, snapshot) = capture(app.rebuilds.as_ref(), app.publications.as_ref());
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

/// Read the rebuild record and the current publication of one moment. Each rebuild
/// step changes the record, and a rebuild replaces the publication only between two of
/// its steps. Two equal reads of the record around one read of the publication
/// therefore show that no rebuild step came between them; otherwise the reads repeat.
/// Each repeat needs a new rebuild step, and rebuild steps come far more slowly than
/// these reads, so the reads end.
pub(crate) fn capture(
    rebuilds: &dyn Rebuilds,
    publications: &dyn Publications,
) -> (RebuildRecord, Arc<Snapshot>) {
    let mut record = rebuilds.record();
    loop {
        let snapshot = publications.current();
        let again = rebuilds.record();
        if again == record {
            return (record, snapshot);
        }
        record = again;
    }
}

/// The build state of a rebuild record and the publication of the same moment, as
/// [`capture`] reads them. The view results come from the documents of `snapshot`, so a
/// later render can only move a view out of the pending list or between the rendered and
/// the failed views of the same catalogue.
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
