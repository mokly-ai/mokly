//! Stream screen requests over one local HTTP/1.1 connection each.

use std::convert::Infallible;
use std::net::SocketAddr;
use std::pin::Pin;
use std::task::{Context, Poll};

use bytes::Bytes;
use http::header::{AUTHORIZATION, COOKIE, FORWARDED, HOST, HeaderValue};
use http::{Method, Request, Response, StatusCode, Uri, Version};
use http_body::{Body, Frame, SizeHint};
use http_body_util::{BodyExt, Empty};
use hyper::body::Incoming;
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use mokly_link::channel::{BodyError, LinkBody};
use tokio::net::TcpStream;
use tokio_util::task::AbortOnDropHandle;

pub(super) async fn screen(
    address: Option<SocketAddr>,
    request: Request<LinkBody>,
) -> Response<LinkBody> {
    if request.method() == Method::CONNECT {
        return empty(StatusCode::METHOD_NOT_ALLOWED);
    }
    if let Some(address) = address.filter(|address| address.ip().is_loopback())
        && let Some(response) = send(address, request).await
    {
        return response;
    }
    empty(StatusCode::SERVICE_UNAVAILABLE)
}

async fn send(address: SocketAddr, mut request: Request<LinkBody>) -> Option<Response<LinkBody>> {
    let host = HeaderValue::from_str(&format!("127.0.0.1:{}", address.port())).ok()?;
    let path = request.uri().path_and_query().cloned();
    *request.uri_mut() = path.map_or_else(|| Uri::from_static("/"), Uri::from);
    *request.version_mut() = Version::HTTP_11;
    let headers = request.headers_mut();
    let proxy: Vec<_> = headers
        .keys()
        .filter(|name| name.as_str().starts_with("proxy-"))
        .cloned()
        .collect();
    for name in proxy {
        headers.remove(name);
    }
    headers.remove(COOKIE);
    headers.remove(AUTHORIZATION);
    headers.remove(FORWARDED);
    headers.insert(HOST, host);

    let io = TcpStream::connect(address).await.ok()?;
    let (mut sender, connection) = http1::handshake(TokioIo::new(io)).await.ok()?;
    let connection = AbortOnDropHandle::new(tokio::spawn(connection));
    let response = sender.send_request(request).await.ok()?;
    Some(response.map(|incoming| {
        ResponseBody {
            incoming,
            _connection: connection,
        }
        .boxed_unsync()
    }))
}

/// Dropping this body also closes the owned HTTP/1.1 connection.
struct ResponseBody {
    incoming: Incoming,
    _connection: AbortOnDropHandle<Result<(), hyper::Error>>,
}

impl Body for ResponseBody {
    type Data = Bytes;
    type Error = BodyError;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, BodyError>>> {
        Pin::new(&mut self.incoming)
            .poll_frame(cx)
            .map(|frame| frame.map(|value| Ok(value?)))
    }

    fn is_end_stream(&self) -> bool {
        self.incoming.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.incoming.size_hint()
    }
}

fn empty(status: StatusCode) -> Response<LinkBody> {
    fn impossible(error: Infallible) -> BodyError {
        match error {}
    }

    let mut response = Response::new(Empty::new().map_err(impossible).boxed_unsync());
    *response.status_mut() = status;
    response
}
