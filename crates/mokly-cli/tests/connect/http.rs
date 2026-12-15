//! Loopback HTTP helpers for the fake host and serve endpoint.

use std::convert::Infallible;
use std::future::Future;
use std::net::SocketAddr;
use std::time::Duration;

use bytes::Bytes;
use http::Response;
use http_body_util::{BodyExt, Full};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::Service;
use hyper_util::rt::TokioIo;
use mokly_link::channel::{BodyError, LinkBody};
use tokio::net::TcpListener;
use tokio::task::JoinSet;
use tokio_util::task::AbortOnDropHandle;

pub(super) const GUARD: Duration = Duration::from_secs(15);

pub(super) async fn guarded<F: Future>(test: F) -> F::Output {
    tokio::time::timeout(GUARD, test)
        .await
        .expect("expected test event")
}

pub(super) struct Server {
    pub(super) address: SocketAddr,
    _listener: AbortOnDropHandle<()>,
}

pub(super) async fn listen<S>(service: S) -> Server
where
    S: Service<http::Request<Incoming>, Response = Response<LinkBody>, Error = BodyError>
        + Clone
        + Send
        + 'static,
    S::Future: Send + 'static,
{
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let task = tokio::spawn(async move {
        let mut clients = JoinSet::new();
        loop {
            tokio::select! {
                result = listener.accept() => {
                    let (io, _) = result.unwrap();
                    let service = service.clone();
                    clients.spawn(async move {
                        let _ = http1::Builder::new().serve_connection(TokioIo::new(io), service)
                            .with_upgrades().await;
                    });
                }
                _ = clients.join_next(), if !clients.is_empty() => {}
            }
        }
    });
    Server {
        address,
        _listener: AbortOnDropHandle::new(task),
    }
}

pub(super) fn full(data: impl Into<Bytes>) -> LinkBody {
    fn never(error: Infallible) -> BodyError {
        match error {}
    }
    Full::new(data.into()).map_err(never).boxed_unsync()
}
