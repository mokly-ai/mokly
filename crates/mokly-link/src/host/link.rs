//! Open channels and send host close codes on an active link.

use futures_util::future::BoxFuture;
use http::uri::{Authority, PathAndQuery, Scheme};
use http::{Method, Request, Response, StatusCode, Uri};
use hyper::client::conn::http2::SendRequest;
use thiserror::Error;
use tokio::sync::watch;

use crate::channel::{LinkBody, RunnerChannel, empty_body, incoming_body, runner_body};
use crate::limits::CLOSE_REASON_BYTES;
use crate::socket::driver::CloseRequest;
use crate::socket::{Close, CloseCode};

use super::status::StatusLines;

/// Opens streams on the active host link.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = HostLinkMock))]
pub trait HostLink: Send + Sync {
    /// Open the full-duplex runner channel.
    fn open_runner(&self) -> BoxFuture<'_, Result<RunnerChannel, ChannelError>>;

    /// Open the machine status stream.
    fn open_status(&self) -> BoxFuture<'_, Result<StatusLines, ChannelError>>;

    /// Stream a request to the machine's screen handler.
    fn screen(
        &self,
        request: Request<LinkBody>,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ChannelError>>;

    /// Start closing the socket. The first close request takes effect.
    fn close(&self, close: HostClose);
}

/// The close codes the host application can send.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum HostClose {
    /// The host ended the link. Sends 4403 with the supplied reason.
    Ended(String),
    /// A new exchange replaced the link. Sends 4409 with the supplied reason.
    Replaced(String),
    /// The host service is shutting down. Sends 1001.
    ShuttingDown,
}

/// Why the host could not open a channel or a screen request.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum ChannelError {
    /// The machine refused to open the runner or status channel.
    #[error("[mokly-link/host] the machine refused the channel with {status}")]
    Refused {
        /// The HTTP status from the machine.
        status: StatusCode,
    },
    /// The HTTP/2 connection is closed.
    #[error("[mokly-link/host] the link is closed")]
    Closed,
    /// HTTP/2 could not complete the request.
    #[error("[mokly-link/host] the HTTP/2 request failed")]
    Http2,
}

pub(super) struct Channels {
    send: SendRequest<LinkBody>,
    close: watch::Sender<Option<CloseRequest>>,
}

impl Channels {
    pub(super) fn new(
        send: SendRequest<LinkBody>,
        close: watch::Sender<Option<CloseRequest>>,
    ) -> Self {
        Self { send, close }
    }

    async fn send(&self, request: Request<LinkBody>) -> Result<Response<LinkBody>, ChannelError> {
        let mut send = self.send.clone();
        if send.ready().await.is_err() {
            return Err(ChannelError::Closed);
        }
        match send.send_request(request).await {
            Ok(response) => Ok(response.map(incoming_body)),
            Err(error) if error.is_closed() => Err(ChannelError::Closed),
            Err(_) => Err(ChannelError::Http2),
        }
    }
}

impl HostLink for Channels {
    fn open_runner(&self) -> BoxFuture<'_, Result<RunnerChannel, ChannelError>> {
        Box::pin(async move {
            let (writer, body) = runner_body();
            let request = channel_request(Method::POST, Uri::from_static("http://runner/"), body);
            let body = accept_channel(self.send(request).await?)?;
            Ok(RunnerChannel::new(body, writer))
        })
    }

    fn open_status(&self) -> BoxFuture<'_, Result<StatusLines, ChannelError>> {
        Box::pin(async move {
            let request = channel_request(
                Method::GET,
                Uri::from_static("http://status/"),
                empty_body(),
            );
            let body = accept_channel(self.send(request).await?)?;
            Ok(StatusLines::new(body))
        })
    }

    fn screen(
        &self,
        mut request: Request<LinkBody>,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ChannelError>> {
        Box::pin(async move {
            let mut parts = http::uri::Parts::default();
            parts.scheme = Some(Scheme::HTTP);
            parts.authority = Some(Authority::from_static("serve"));
            parts.path_and_query = Some(
                request
                    .uri()
                    .path_and_query()
                    .cloned()
                    .unwrap_or(PathAndQuery::from_static("/")),
            );
            let Ok(uri) = Uri::from_parts(parts) else {
                return Err(ChannelError::Http2);
            };
            *request.uri_mut() = uri;
            self.send(request).await
        })
    }

    fn close(&self, close: HostClose) {
        let (code, mut reason) = match close {
            HostClose::Ended(reason) => (CloseCode::ENDED, reason),
            HostClose::Replaced(reason) => (CloseCode::REPLACED, reason),
            HostClose::ShuttingDown => (CloseCode::GOING_AWAY, String::new()),
        };
        reason.truncate(reason.floor_char_boundary(CLOSE_REASON_BYTES));
        self.close.send_if_modified(|active| {
            if active.is_some() {
                return false;
            }
            *active = Some(CloseRequest {
                close: Close { code, reason },
                drain_writes: false,
            });
            true
        });
    }
}

fn channel_request(method: Method, uri: Uri, body: LinkBody) -> Request<LinkBody> {
    let mut request = Request::new(body);
    *request.method_mut() = method;
    *request.uri_mut() = uri;
    request
}

fn accept_channel(response: Response<LinkBody>) -> Result<LinkBody, ChannelError> {
    let status = response.status();
    if status != StatusCode::OK {
        return Err(ChannelError::Refused { status });
    }
    Ok(response.into_body())
}
