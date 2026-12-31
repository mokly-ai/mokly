//! The live listener's allowlist and browser output dispatch.

use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::Response;
use axum::{Router, routing};
use mokly_model::namespace::{generated, viewer};
use mokly_static::live_document::DIRECTORY;

use crate::application::{Application, authored};
use crate::snapshot::Snapshot;
use crate::{generated_routes, response, security};

#[derive(Clone)]
struct Frames {
    app: Arc<Application>,
    numeric_host: String,
    named_host: String,
    policy: HeaderValue,
}

/// The policy of every live port response: Serve's shell and the live port
/// itself may frame it, and no form request leaves it.
fn frame_policy(main_port: u16) -> String {
    format!(
        "frame-ancestors 'self' http://127.0.0.1:{main_port} http://localhost:{main_port}; form-action 'none'"
    )
}

pub(crate) fn router(app: Arc<Application>, main_port: u16, live_port: u16) -> Router {
    let policy = frame_policy(main_port);
    let state = Frames {
        app,
        numeric_host: format!("127.0.0.1:{live_port}"),
        named_host: format!("localhost:{live_port}"),
        policy: HeaderValue::from_str(&policy).unwrap_or_else(|_| {
            HeaderValue::from_static("frame-ancestors 'none'; form-action 'none'")
        }),
    };
    Router::new()
        .fallback(routing::any(dispatch))
        .with_state(state)
}

async fn dispatch(State(frames): State<Frames>, request: Request) -> Response {
    let head = request.method() == Method::HEAD;
    let mut result = route(&frames, request).await;
    let headers = result.headers_mut();
    headers.insert("content-security-policy", frames.policy);
    headers.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    if head {
        *result.body_mut() = Body::empty();
    }
    result
}

async fn route(frames: &Frames, request: Request) -> Response {
    if !security::host(request.headers())
        .is_some_and(|host| host == frames.numeric_host || host == frames.named_host)
    {
        return response::error(
            StatusCode::FORBIDDEN,
            "forbidden",
            "Use the local catalogue address.",
        );
    }
    if request.method() != Method::GET && request.method() != Method::HEAD {
        return response::method("GET, HEAD");
    }
    if request.uri().scheme().is_some() || request.uri().authority().is_some() {
        return response::missing();
    }
    let Some(path) = security::decode(request.uri().path()) else {
        return response::missing();
    };
    let app = &frames.app;
    let snapshot = app.publications.current();
    let headers = request.headers();
    if path == viewer("client/frame-probe.js")
        && let Some(file) = snapshot.assets.get(&path)
    {
        return response::bytes(StatusCode::OK, &file.content_type, file.bytes.clone());
    }
    if let Some(route) = path.strip_prefix(&generated("")) {
        if let Some(file) = browser_name(route) {
            return browser_file(app, snapshot, file, headers).await;
        }
        return generated_routes::route(app, &snapshot, route, headers, true).await;
    }
    if let Some(path) = path.strip_prefix("static/") {
        return authored(app, &snapshot, path, request).await;
    }
    response::missing()
}

pub(crate) fn browser_name(route: &str) -> Option<&str> {
    route.strip_prefix(DIRECTORY)?.strip_prefix('/')
}

pub(crate) async fn browser_file(
    app: &Application,
    snapshot: Arc<Snapshot>,
    name: &str,
    headers: &HeaderMap,
) -> Response {
    match app
        .work
        .browser_file(snapshot, app.publications.clone(), name.into())
        .await
    {
        Ok(Some(file)) => file.response(headers).await,
        Ok(None) => response::missing(),
        Err(_) => response::error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "render-failed",
            "The live view could not be loaded.",
        ),
    }
}

#[cfg(test)]
#[path = "_tests_/live_routes_tests.rs"]
mod live_routes_tests;
