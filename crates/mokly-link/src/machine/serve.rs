//! Machine interfaces and the lifetime of its HTTP/2 server.

use std::convert::Infallible;
use std::future::{Future, pending, poll_fn};
use std::pin::pin;
use std::sync::Arc;
use std::task::Poll;

use futures_util::future::BoxFuture;
use http::{Request, Response};
use hyper::server::conn::http2;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use tokio_util::sync::CancellationToken;
use url::Url;

use crate::channel::{LinkBody, LinkExecutor, RunnerChannel};
use crate::limits::{CONNECTION_WINDOW, FRAME_TIMEOUT, HEADER_LIST, MAX_STREAMS, STREAM_WINDOW};
use crate::socket::driver::{Role, transport};
use crate::socket::lifecycle::Lifecycle;
use crate::socket::pipe::WriteBlocked;
use crate::socket::{Close, CloseCode, LinkEnd, Lost, Socket};
use crate::wire::exchange::LinkToken;

use super::dial::{DialError, dial};
use super::router::Router;
use super::status::StatusBoard;

/// Opens and serves one machine link at a time.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = MachineMock))]
pub trait Machine: Send + Sync {
    /// Open the authenticated WebSocket. The caller supplies the timeout.
    fn dial<'a>(
        &'a self,
        link_url: &'a Url,
        token: &'a LinkToken,
    ) -> BoxFuture<'a, Result<Box<dyn Socket>, DialError>>;

    /// Run HTTP/2 on the socket until it closes or the future is dropped.
    fn serve(
        &self,
        socket: Box<dyn Socket>,
        handler: Arc<dyn MachineHandler>,
        status: StatusBoard,
        closer: LinkCloser,
    ) -> BoxFuture<'static, LinkEnd>;
}

/// Receives the channels that a host opens on a machine.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = MachineHandlerMock))]
pub trait MachineHandler: Send + Sync {
    /// Respond to a screen request with a streaming response.
    fn screen(&self, request: Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>>;

    /// Attach to a newly accepted runner channel.
    fn runner(&self, channel: RunnerChannel);
}

/// The real machine implementation.
#[derive(Clone, Copy, Debug, Default)]
pub struct LinkMachine;

impl Machine for LinkMachine {
    fn dial<'a>(
        &'a self,
        link_url: &'a Url,
        token: &'a LinkToken,
    ) -> BoxFuture<'a, Result<Box<dyn Socket>, DialError>> {
        Box::pin(dial(link_url, token, &[]))
    }

    fn serve(
        &self,
        socket: Box<dyn Socket>,
        handler: Arc<dyn MachineHandler>,
        status: StatusBoard,
        closer: LinkCloser,
    ) -> BoxFuture<'static, LinkEnd> {
        Box::pin(serve(socket, handler, status, closer))
    }
}

/// Requests a normal machine close after queued HTTP/2 output is sent.
#[derive(Clone, Debug)]
pub struct LinkCloser(Lifecycle);

impl Default for LinkCloser {
    fn default() -> Self {
        Self(Lifecycle::new(FRAME_TIMEOUT))
    }
}

impl LinkCloser {
    /// Create a close trigger for one link.
    pub fn new() -> Self {
        Self::default()
    }

    /// Request close 1000 within the current heartbeat deadline.
    /// Call after publishing the goodbye line.
    pub fn close(&self) {
        self.0.request_close(
            Close {
                code: CloseCode::NORMAL,
                reason: String::new(),
            },
            true,
        );
    }
}

async fn serve(
    socket: Box<dyn Socket>,
    handler: Arc<dyn MachineHandler>,
    status: StatusBoard,
    closer: LinkCloser,
) -> LinkEnd {
    let tasks = CancellationToken::new();
    let _tasks_guard = tasks.clone().drop_guard();
    let drained = CancellationToken::new();
    let (io, driver, blocked) = transport(
        socket,
        Role::Machine,
        closer.0.clone(),
        Some(drained.clone()),
    );
    let router = Arc::new(Router::new(handler, status));

    let routes = router.clone();
    let service = service_fn(move |request| {
        let routes = routes.clone();
        async move { Ok::<_, Infallible>(routes.route(request).await) }
    });

    let connection = http2::Builder::new(LinkExecutor(tasks))
        .adaptive_window(false)
        .initial_stream_window_size(STREAM_WINDOW)
        .initial_connection_window_size(CONNECTION_WINDOW)
        .max_concurrent_streams(MAX_STREAMS)
        .max_header_list_size(HEADER_LIST)
        .keep_alive_interval(None)
        .enable_connect_protocol()
        .auto_date_header(false)
        .serve_connection(TokioIo::new(io), service);

    tokio::select! {
        biased;
        end = driver => end,
        end = run_server(connection, router, closer, drained, blocked) => end,
    }
}

async fn run_server(
    connection: impl Future<Output = hyper::Result<()>>,
    router: Arc<Router>,
    closer: LinkCloser,
    drained: CancellationToken,
    blocked: WriteBlocked,
) -> LinkEnd {
    let mut connection = pin!(connection);
    tokio::select! {
        biased;
        _ = closer.0.closing() => {}
        result = &mut connection => return http_end(result),
    }

    tokio::select! {
        biased;
        _ = router.drain_status() => {}
        result = &mut connection => return http_end(result),
    }

    // A pending h2 poll with no blocked write has queued its pending output.
    // Stop polling h2 here so the driver can send the queue before close.
    let result = poll_fn(|cx| {
        blocked.clear();
        match connection.as_mut().poll(cx) {
            Poll::Ready(result) => Poll::Ready(Some(result)),
            Poll::Pending if blocked.get() => Poll::Pending,
            Poll::Pending => Poll::Ready(None),
        }
    })
    .await;
    if let Some(result) = result {
        return http_end(result);
    }

    drained.cancel();
    pending().await
}

fn http_end(result: hyper::Result<()>) -> LinkEnd {
    if let Err(error) = result {
        tracing::debug!(%error, "machine HTTP/2 connection ended");
    }
    LinkEnd::Lost(Lost::Http2)
}
