//! Forward screen request data and filter reader and hop-by-hop fields.

use std::pin::Pin;
use std::task::{Context, Poll, ready};

use axum::http::header::{self, HeaderName, HeaderValue};
use axum::http::{HeaderMap, Request, Response};
use bytes::Bytes;
use http_body_util::BodyExt;
use hyper::body::{Body, Frame, SizeHint};
use mokly_link::channel::{BodyError, LinkBody};
use mokly_link::host::ChannelError;
use uuid::Uuid;

use super::{ScreenError, State};

impl State {
    pub(super) async fn screen(
        &self,
        link_id: Uuid,
        mut request: Request<LinkBody>,
    ) -> Result<Response<LinkBody>, ScreenError> {
        let link = self.registry.get(link_id).ok_or(ScreenError::NotHeld)?;
        strip_headers(request.headers_mut());
        let request = request.map(|body| ScreenBody(body).boxed_unsync());
        match link.screen(request).await {
            Ok(response) => Ok(response),
            Err(ChannelError::Closed) => Err(ScreenError::Closed),
            Err(ChannelError::Refused { .. } | ChannelError::Http2) => Err(ScreenError::Failed),
        }
    }
}

fn strip_headers(headers: &mut HeaderMap) {
    let trailers = headers.contains_key(header::TE)
        && headers.get_all(header::TE).iter().all(|value| {
            value
                .as_bytes()
                .trim_ascii()
                .eq_ignore_ascii_case(b"trailers")
        });
    let connection_headers: Vec<_> = headers
        .get_all(header::CONNECTION)
        .iter()
        .flat_map(|value| value.as_bytes().split(|byte| *byte == b','))
        .filter_map(|name| HeaderName::from_bytes(name.trim_ascii()).ok())
        .collect();
    for name in connection_headers {
        headers.remove(name);
    }
    for name in [
        header::COOKIE,
        header::AUTHORIZATION,
        header::FORWARDED,
        HeaderName::from_static("x-csrf-token"),
        HeaderName::from_static("x-forwarded-for"),
        HeaderName::from_static("x-forwarded-host"),
        HeaderName::from_static("x-forwarded-proto"),
        HeaderName::from_static("x-real-ip"),
        header::HOST,
        header::CONNECTION,
        HeaderName::from_static("keep-alive"),
        header::TRANSFER_ENCODING,
        header::UPGRADE,
        header::TE,
    ] {
        headers.remove(name);
    }
    let proxy_headers: Vec<_> = headers
        .keys()
        .filter(|name| name.as_str().starts_with("proxy-"))
        .cloned()
        .collect();
    for name in proxy_headers {
        headers.remove(name);
    }
    if trailers {
        headers.insert(header::TE, HeaderValue::from_static("trailers"));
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
#[path = "_tests_/screen_tests.rs"]
mod tests;
