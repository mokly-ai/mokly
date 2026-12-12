//! Decode and answer a file diff request on the internal link server.

use axum::body::{Body, to_bytes};
use axum::http::{HeaderValue, Method, Request, Response, StatusCode, Uri, header};
use bytes::Bytes;
use http_body_util::Full;
use mokly_link::channel::LinkBody;
use uuid::Uuid;

use super::State;
use super::diff::{DiffAnswer, RunnerDiffError, RunnerDiffRequest};

const REQUEST_LIMIT: usize = 64 * 1024;

/// A request for the internal diff route, including an invalid target.
pub(super) enum DiffTarget {
    /// The link ID in a valid diff target.
    Link(Uuid),
    /// A diff target with a bad ID, extra path or query.
    Invalid,
}

impl DiffTarget {
    /// Recognize the diff route before dispatching any screen request.
    pub(super) fn parse(uri: &Uri) -> Option<Self> {
        let (id, rest) = uri.path().strip_prefix("/links/")?.split_once('/')?;
        if rest != "diff" && !rest.starts_with("diff/") {
            return None;
        }
        if rest != "diff" || uri.query().is_some() {
            return Some(Self::Invalid);
        }
        Some(id.parse().map_or(Self::Invalid, Self::Link))
    }
}

impl State {
    /// Answer from the local registry. This request never makes a second hop.
    pub(super) async fn internal_diff(
        &self,
        target: DiffTarget,
        request: Request<LinkBody>,
    ) -> Response<Full<Bytes>> {
        let DiffTarget::Link(id) = target else {
            return empty(StatusCode::BAD_REQUEST);
        };
        if request.method() != Method::POST {
            return empty(StatusCode::BAD_REQUEST);
        }
        let Ok(body) = to_bytes(Body::new(request.into_body()), REQUEST_LIMIT).await else {
            return empty(StatusCode::BAD_REQUEST);
        };
        let Ok(request) = serde_json::from_slice::<RunnerDiffRequest>(&body) else {
            return empty(StatusCode::BAD_REQUEST);
        };
        let answer = match self.diff_local(id, request).await {
            Ok(result) => DiffAnswer::Runner { result },
            Err(RunnerDiffError::NotHeld) => DiffAnswer::NotHeld,
            Err(RunnerDiffError::Offline) => DiffAnswer::Offline,
            Err(RunnerDiffError::Timeout) => DiffAnswer::Timeout,
            Err(RunnerDiffError::Failed | RunnerDiffError::Unreachable) => {
                return empty(StatusCode::INTERNAL_SERVER_ERROR);
            }
        };
        let body = match serde_json::to_vec(&answer) {
            Ok(body) => body,
            Err(error) => {
                tracing::warn!(%error, "encode internal diff answer failed");
                return empty(StatusCode::INTERNAL_SERVER_ERROR);
            }
        };
        let mut response = Response::new(Full::from(body));
        response.headers_mut().insert(
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/json"),
        );
        response
    }
}

fn empty(status: StatusCode) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::default());
    *response.status_mut() = status;
    response
}
