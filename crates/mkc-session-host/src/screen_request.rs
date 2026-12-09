//! Screen requests contain only fields that serve reads.

use std::pin::Pin;
use std::task::{Context, Poll, ready};

use bytes::Bytes;
use http::header::{self, HeaderName, HeaderValue};
use http::uri::PathAndQuery;
use http::{Method, Request, Uri};
use http_body_util::BodyExt;
use hyper::body::{Body, Frame, SizeHint};
use mokly_link::channel::{BodyError, LinkBody};
use thiserror::Error;

/// Render credential that the session host admits in CORS preflights.
pub const RENDER_TOKEN_HEADER: HeaderName = HeaderName::from_static("x-mokly-render-token");

/// A request field that the machine needs to serve a screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum ScreenField {
    /// Supported compression encodings for catalogue data.
    AcceptEncoding,
    /// Length of the request body.
    ContentLength,
    /// Media type of a render request.
    ContentType,
    /// Entity tags for conditional reads.
    IfNoneMatch,
    /// Origin checked by the render route.
    Origin,
    /// Render route credential issued by serve.
    RenderToken,
}

impl ScreenField {
    const ALL: [Self; 6] = [
        Self::AcceptEncoding,
        Self::ContentLength,
        Self::ContentType,
        Self::IfNoneMatch,
        Self::Origin,
        Self::RenderToken,
    ];

    fn name(self) -> HeaderName {
        match self {
            Self::AcceptEncoding => header::ACCEPT_ENCODING,
            Self::ContentLength => header::CONTENT_LENGTH,
            Self::ContentType => header::CONTENT_TYPE,
            Self::IfNoneMatch => header::IF_NONE_MATCH,
            Self::Origin => header::ORIGIN,
            Self::RenderToken => RENDER_TOKEN_HEADER,
        }
    }
}

/// A request with an origin-form target, allowed fields and a data-only body.
pub struct ScreenRequest {
    method: Method,
    path_and_query: PathAndQuery,
    fields: Vec<(ScreenField, HeaderValue)>,
    body: LinkBody,
}

/// The input has no origin-form screen path.
#[derive(Debug, Error)]
pub enum ScreenRequestError {
    /// The screen path must start with a slash.
    #[error("[mkc-session-host/replica] invalid screen request path")]
    InvalidPath,
}

impl ScreenRequest {
    /// Copy the allowed fields and keep the method and encoded path and query.
    pub fn new(request: Request<LinkBody>) -> Result<Self, ScreenRequestError> {
        let (parts, body) = request.into_parts();
        let target = parts
            .uri
            .path_and_query()
            .ok_or(ScreenRequestError::InvalidPath)?;
        let raw_target = target.as_str();
        let path_and_query = match raw_target.as_bytes().first() {
            Some(b'/') => target.clone(),
            Some(b'?') => format!("/{raw_target}")
                .parse()
                .ok()
                .ok_or(ScreenRequestError::InvalidPath)?,
            _ => return Err(ScreenRequestError::InvalidPath),
        };
        let mut fields = Vec::new();
        for field in ScreenField::ALL {
            for value in parts.headers.get_all(field.name()) {
                fields.push((field, value.clone()));
            }
        }
        Ok(Self {
            method: parts.method,
            path_and_query,
            fields,
            body: ScreenBody(body).boxed_unsync(),
        })
    }

    /// The encoded origin-form target of the request.
    pub fn path_and_query(&self) -> &PathAndQuery {
        &self.path_and_query
    }

    /// Rebuild the HTTP request for a particular transport.
    pub fn into_http(self, target: Uri) -> Request<LinkBody> {
        let mut request = Request::new(self.body);
        *request.method_mut() = self.method;
        *request.uri_mut() = target;
        for (field, value) in self.fields {
            request.headers_mut().append(field.name(), value);
        }
        request
    }
}

struct ScreenBody(LinkBody);

impl Body for ScreenBody {
    type Data = Bytes;
    type Error = BodyError;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, BodyError>>> {
        loop {
            match ready!(Pin::new(&mut self.0).poll_frame(cx)) {
                Some(Ok(frame)) if !frame.is_data() => {}
                frame => return Poll::Ready(frame),
            }
        }
    }

    fn is_end_stream(&self) -> bool {
        self.0.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.0.size_hint()
    }
}

#[cfg(test)]
#[path = "_tests_/screen_request_tests.rs"]
mod tests;
