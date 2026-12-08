//! Own the fixed loopback HTTP listener for the Connect command.

use std::convert::Infallible;
use std::io;
use std::net::{Ipv4Addr, SocketAddr};
use std::time::Duration;

use async_trait::async_trait;
use http::Request;
use http_body_util::BodyExt;
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use mokly_link::channel::BodyError;
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinSet;
use tokio_util::task::AbortOnDropHandle;

use crate::redaction::Message;

use super::forward::{self, Source};
use super::lines::Lines;
use super::serve::supervisor::ServeAddress;

/// Bind the command's local HTTP listener.
#[async_trait]
pub trait OriginBinder: Send + Sync {
    /// Bind to an available loopback port.
    async fn bind(&self) -> io::Result<TcpListener>;
}

/// Bind on IPv4 loopback with a port assigned by the system.
pub struct LoopbackOrigin;

#[async_trait]
impl OriginBinder for LoopbackOrigin {
    async fn bind(&self) -> io::Result<TcpListener> {
        TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await
    }
}

/// Share the live Serve address with both paths and own the fixed origin.
pub(super) struct Forwarding {
    /// The current Serve listener, shared with the link and the proxy.
    pub(super) upstream: ServeAddress,
    local: Option<LocalListener>,
}

struct LocalListener {
    address: SocketAddr,
    _task: AbortOnDropHandle<()>,
}

impl Forwarding {
    /// Start forwarding before the exchange, if loopback binding succeeds.
    pub(super) async fn start(binder: &dyn OriginBinder, lines: Lines<'_>) -> Self {
        let upstream = ServeAddress::default();
        let local = match LocalListener::bind(binder, upstream.clone()).await {
            Ok(listener) => Some(listener),
            Err(error) => {
                lines.warning(
                    &Message::new()
                        .fixed("Connect could not start the local serve origin: ")
                        .input(error)
                        .fixed("."),
                );
                None
            }
        };
        Self { upstream, local }
    }

    /// The origin used by every turn for this run.
    pub(super) fn address(&self) -> Option<SocketAddr> {
        self.local.as_ref().map(|listener| listener.address)
    }
}

impl LocalListener {
    async fn bind(binder: &dyn OriginBinder, upstream: ServeAddress) -> io::Result<Self> {
        let listener = binder.bind().await?;
        Ok(Self {
            address: listener.local_addr()?,
            _task: AbortOnDropHandle::new(tokio::spawn(accept(listener, upstream))),
        })
    }
}

async fn accept(listener: TcpListener, upstream: ServeAddress) {
    let mut clients = JoinSet::new();
    loop {
        tokio::select! {
            result = listener.accept() => match result {
                Ok((socket, _)) => {
                    clients.spawn(connection(socket, upstream.clone()));
                }
                Err(error) => {
                    tracing::warn!(%error, "Connect could not accept a local serve request");
                    tokio::time::sleep(Duration::from_secs(1)).await;
                }
            },
            _ = clients.join_next(), if !clients.is_empty() => {}
        }
    }
}

async fn connection(socket: TcpStream, upstream: ServeAddress) {
    let proxy = service_fn(|request: Request<Incoming>| {
        let address = upstream.get();
        let request = request.map(|body| body.map_err(BodyError::from).boxed_unsync());
        async move { Ok::<_, Infallible>(forward::request(address, request, Source::Local).await) }
    });
    let _ = http1::Builder::new()
        .serve_connection(TokioIo::new(socket), proxy)
        .await;
}
