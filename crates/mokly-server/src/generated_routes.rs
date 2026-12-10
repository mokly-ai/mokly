//! Generated resource delivery uses one pinned publication and the shared worker pool.

use std::sync::Arc;

use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;

use crate::application::Application;
use crate::asset_response;
use crate::error::ServerError;
use crate::json_delivery::JsonBody;
use crate::publication::Delivery;
use crate::snapshot::Snapshot;
use crate::{response, validator};

/// Deliver one declared asset or document without resolving a later publication.
pub(crate) async fn route(
    app: &Application,
    snapshot: &Arc<Snapshot>,
    route: &str,
    headers: &HeaderMap,
) -> Response {
    if route.starts_with("assets/") {
        return match app
            .work
            .asset(snapshot.documents.clone(), route.into())
            .await
        {
            Ok(Some(file)) => asset_response::deliver(file, headers).await,
            Ok(None) => response::missing(),
            Err(error) => {
                app.diagnostics.failed(&error);
                response::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "render-failed",
                    "The asset could not be rendered. Try again.",
                )
            }
        };
    }
    if route.starts_with("styles/") {
        return match app
            .work
            .stylesheet(snapshot.documents.clone(), route.into())
            .await
        {
            Ok(Some(stylesheet)) => validator::deliver(headers, stylesheet.etag, || {
                let file = stylesheet.file;
                response::bytes(StatusCode::OK, &file.content_type, file.bytes)
            }),
            Ok(None) => response::missing(),
            Err(error) => document_failed(app, &error),
        };
    }

    let result = app
        .work
        .generated(snapshot.documents.clone(), route.into())
        .await;
    app.publisher.completed(snapshot.clone(), route.into());
    match result {
        Ok(Some(file)) => response::bytes(StatusCode::OK, &file.content_type, file.bytes),
        Ok(None) => response::missing(),
        Err(error) => view_failed(app, snapshot, &error),
    }
}

/// Render a current visual view and deliver its canonical map when available.
pub(crate) async fn element_map(
    app: &Application,
    delivery: &Delivery,
    path: &str,
    key: &str,
    headers: &HeaderMap,
) -> Response {
    let snapshot = &delivery.snapshot;
    let Some((route, _)) = snapshot
        .document_keys
        .iter()
        .find(|(route, document_key)| *document_key == key && snapshot.views.contains_key(*route))
    else {
        return response::missing();
    };
    let result = app
        .work
        .element_map(snapshot.documents.clone(), route.clone())
        .await;
    app.publisher.completed(snapshot.clone(), route.clone());
    match result {
        Ok(Some(bytes)) => {
            delivery
                .gzip
                .response(path, headers, JsonBody::Whole(bytes))
                .await
        }
        Ok(None) => response::missing(),
        Err(error) => view_failed(app, snapshot, &error),
    }
}

fn view_failed(app: &Application, snapshot: &Snapshot, error: &ServerError) -> Response {
    if matches!(error, ServerError::FrameProbe { .. })
        && snapshot
            .documents
            .probe_completions()
            .and_then(|probe| probe.diagnostics())
            .is_some()
    {
        return failed_response();
    }
    document_failed(app, error)
}

fn document_failed(app: &Application, error: &ServerError) -> Response {
    app.diagnostics.failed(error);
    failed_response()
}

fn failed_response() -> Response {
    response::error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "render-failed",
        "The document could not be rendered. Try again.",
    )
}
