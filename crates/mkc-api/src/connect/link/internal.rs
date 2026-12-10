//! Plain HTTP server for requests to the replica that holds a link.

use std::convert::Infallible;
use std::io;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::http::{Method, Request, Response, Uri};
use futures_util::future::BoxFuture;
use http_body_util::{BodyExt, Either};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::{TokioIo, TokioTimer};
use mkc_session_host::screen_failure::ScreenFailure;
use mkc_session_host::screen_request::ScreenRequest;
use mkc_session_host::wire::{
    CONNECT_METHOD, ERROR_HEADER, METHOD_HEADER, incoming_body, screen_target,
};
use mokly_link::channel::LinkBody;
use thiserror::Error;
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinSet;
use tokio::time;

use super::State;
use super::internal_diff::DiffTarget;

const ACCEPT_RETRY_DELAY: Duration = Duration::from_secs(1);

/// The internal screen server could not bind or record its address.
#[derive(Debug, Error)]
pub enum InternalScreenBindError {
    /// The configured address could not be bound.
    #[error("[mkc-api/connect/link] bind internal screen listener at {address}: {source}")]
    Bind {
        /// The configured address.
        address: SocketAddr,
        /// Error returned by the operating system.
        source: io::Error,
    },
    /// The operating system could not report the address of the listener.
    #[error("[mkc-api/connect/link] read internal screen listener address: {0}")]
    Address(#[source] io::Error),
    /// This replica already recorded its bound address.
    #[error("[mkc-api/connect/link] internal screen listener already bound")]
    AlreadyBound,
}

/// The bound server of one replica.
pub struct InternalScreenServer {
    /// Internal address with the actual port.
    pub address: SocketAddr,
    /// Serves until listener shutdown.
    pub serve: BoxFuture<'static, ()>,
}

/// Accept raw connections for the HTTP/1.1 screen server.
#[cfg_attr(test, unimock::unimock(api = InternalAcceptorMock))]
trait InternalAcceptor: Send + Sync {
    fn accept(&self) -> BoxFuture<'_, io::Result<(TcpStream, SocketAddr)>>;
}

impl InternalAcceptor for TcpListener {
    fn accept(&self) -> BoxFuture<'_, io::Result<(TcpStream, SocketAddr)>> {
        Box::pin(TcpListener::accept(self))
    }
}

impl State {
    /// Record the address before giving the caller the server to poll.
    pub(super) async fn bind_internal(
        self: Arc<Self>,
        address: SocketAddr,
    ) -> Result<InternalScreenServer, InternalScreenBindError> {
        let bound = match TcpListener::bind(address).await {
            Ok(bound) => bound,
            Err(source) => return Err(InternalScreenBindError::Bind { address, source }),
        };
        let address = match bound.local_addr() {
            Ok(address) => address,
            Err(source) => return Err(InternalScreenBindError::Address(source)),
        };
        if self.address.set(address).is_err() {
            return Err(InternalScreenBindError::AlreadyBound);
        }
        let serve = Box::pin(async move { self.serve_internal(&bound).await });
        Ok(InternalScreenServer { address, serve })
    }

    async fn serve_internal(self: Arc<Self>, bound: &dyn InternalAcceptor) {
        let mut connections = JoinSet::new();
        loop {
            tokio::select! {
                biased;
                () = self.stopping.cancelled() => return,
                Some(result) = connections.join_next() => {
                    if let Err(error) = result {
                        tracing::warn!(%error, "internal screen connection task failed");
                    }
                }
                accepted = bound.accept() => {
                    let (stream, peer) = match accepted {
                        Ok(connection) => connection,
                        Err(error) => {
                            tracing::warn!(%error, "internal screen accept failed");
                            let _ = self.stopping
                                .run_until_cancelled(time::sleep(ACCEPT_RETRY_DELAY))
                                .await;
                            continue;
                        }
                    };
                    let state = self.clone();
                    connections.spawn(async move {
                        let service = service_fn(|request: Request<Incoming>| async {
                            Ok::<_, Infallible>(state.internal_request(request.map(incoming_body)).await)
                        });
                        let result = http1::Builder::new()
                            .timer(TokioTimer::new())
                            .auto_date_header(false)
                            .serve_connection(TokioIo::new(stream), service)
                            .await;
                        if let Err(error) = result {
                            tracing::debug!(%peer, %error, "internal screen connection ended");
                        }
                    });
                }
            }
        }
    }

    async fn internal_request(&self, request: Request<LinkBody>) -> Response<LinkBody> {
        if let Some(target) = DiffTarget::parse(request.uri()) {
            return self
                .internal_diff(target, request)
                .await
                .map(|body| Either::<_, LinkBody>::Left(body).boxed_unsync());
        }
        self.internal_screen(request).await
    }

    async fn internal_screen(&self, mut request: Request<LinkBody>) -> Response<LinkBody> {
        let Some((id, path)) = screen_target(request.uri()) else {
            return ScreenFailure::Invalid.into_response();
        };
        let headers = request.headers();
        if headers.contains_key(METHOD_HEADER) {
            if request.method() != Method::POST
                || headers
                    .get_all(METHOD_HEADER)
                    .iter()
                    .any(|value| value.as_bytes() != CONNECT_METHOD.as_bytes())
            {
                return ScreenFailure::Invalid.into_response();
            }
            *request.method_mut() = Method::CONNECT;
        }
        *request.uri_mut() = Uri::from(path);
        let Ok(request) = ScreenRequest::new(request) else {
            return ScreenFailure::Invalid.into_response();
        };
        match self.screen_local(id, request).await {
            Ok(mut response) => {
                response.headers_mut().remove(ERROR_HEADER);
                response
            }
            Err(error) => ScreenFailure::from(error).into_response(),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/internal_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/internal_accept_tests.rs"]
mod accept_tests;

#[cfg(test)]
#[path = "_tests_/internal_diff_tests.rs"]
mod diff_tests;
