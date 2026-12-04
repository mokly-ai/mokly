//! Host connection setup and ownership of its background tasks.

use std::pin::pin;
use std::sync::Arc;

use futures_util::future::BoxFuture;
use hyper::client::conn::http2;
use hyper_util::rt::TokioIo;
use thiserror::Error;
use tokio::sync::{oneshot, watch};
use tokio_util::sync::CancellationToken;
use tokio_util::task::AbortOnDropHandle;

use crate::channel::{LinkBody, LinkExecutor};
use crate::limits::{CONNECTION_WINDOW, HEADER_LIST, STREAM_WINDOW};
use crate::socket::driver::{CloseRequest, Role, transport};
use crate::socket::{LinkEnd, Lost, Socket};

use super::link::{Channels, HostLink};

/// Attaches a host to an accepted WebSocket.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = HostMock))]
pub trait Host: Send + Sync {
    /// Start the HTTP/2 client on the supplied socket.
    fn connect(
        &self,
        socket: Box<dyn Socket>,
    ) -> BoxFuture<'static, Result<HostConnection, HostError>>;
}

/// The real host implementation.
#[derive(Clone, Copy, Debug, Default)]
pub struct LinkHost;

/// The open host link and the future that owns its lifetime.
pub struct HostConnection {
    /// The channels of the active link.
    pub link: Arc<dyn HostLink>,
    /// The reason the link ended. Drop the future to end the link.
    pub ended: BoxFuture<'static, LinkEnd>,
}

/// The host could not start HTTP/2 on the socket.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum HostError {
    /// The HTTP/2 connection ended before the host could use it.
    #[error("[mokly-link/host] could not start the HTTP/2 connection")]
    Http2,
}

impl Host for LinkHost {
    fn connect(
        &self,
        socket: Box<dyn Socket>,
    ) -> BoxFuture<'static, Result<HostConnection, HostError>> {
        Box::pin(async move {
            let (ready, connected) = oneshot::channel();
            let (close, closing) = watch::channel(None);
            let keep_close = close.clone();
            let task = AbortOnDropHandle::new(tokio::spawn(async move {
                let _keep_close = keep_close;
                connect(socket, closing, ready).await
            }));
            let Ok(send) = connected.await else {
                return Err(HostError::Http2);
            };
            Ok(HostConnection {
                link: Arc::new(Channels::new(send, close)),
                ended: Box::pin(async move { task.await.unwrap_or(LinkEnd::Lost(Lost::Http2)) }),
            })
        })
    }
}

async fn connect(
    socket: Box<dyn Socket>,
    closing: watch::Receiver<Option<CloseRequest>>,
    ready: oneshot::Sender<http2::SendRequest<LinkBody>>,
) -> LinkEnd {
    let tasks = CancellationToken::new();
    let _tasks_guard = tasks.clone().drop_guard();
    let (io, driver, _) = transport(socket, Role::Host, closing);
    let mut connection = pin!(async {
        let (send, connection) = http2::Builder::new(LinkExecutor(tasks))
            .adaptive_window(false)
            .initial_stream_window_size(STREAM_WINDOW)
            .initial_connection_window_size(CONNECTION_WINDOW)
            .max_header_list_size(HEADER_LIST)
            .keep_alive_interval(None)
            .handshake(TokioIo::new(io))
            .await?;
        if ready.send(send.clone()).is_ok() {
            connection.await?;
        }
        Ok::<_, hyper::Error>(())
    });

    tokio::select! {
        biased;
        end = driver => {
            if !matches!(end, LinkEnd::Closed(_)) {
                // The driver has closed the read pipe. Consume any final
                // HTTP/2 bytes before reporting the peer's WebSocket close.
                let _ = connection.await;
            }
            end
        }
        result = &mut connection => {
            if let Err(error) = result {
                tracing::debug!(%error, "host HTTP/2 connection ended");
            }
            LinkEnd::Lost(Lost::Http2)
        }
    }
}
