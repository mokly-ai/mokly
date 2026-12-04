//! In-process peers and streaming HTTP bodies for the link tests.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
#![allow(dead_code)]

use std::sync::Arc;

use bytes::Bytes;
use futures_util::future::BoxFuture;
use futures_util::{Stream, StreamExt, stream};
use http::{Request, Response};
use http_body::Frame;
use http_body_util::{BodyExt, Empty, Full, StreamBody};
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::host::{Host, HostConnection, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine, MachineHandler, StatusBoard};
use mokly_link::socket::{self, LinkEnd};
use mokly_link::wire::status::ServeState;
use tokio::io::duplex;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

pub(crate) struct Handler {
    screen: Box<dyn Fn(Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>> + Send + Sync>,
    runner: mpsc::UnboundedSender<RunnerChannel>,
}

impl Handler {
    pub(crate) fn with_screen<F>(screen: F) -> (Arc<Self>, mpsc::UnboundedReceiver<RunnerChannel>)
    where
        F: Fn(Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>> + Send + Sync + 'static,
    {
        let (runner, channels) = mpsc::unbounded_channel();
        (
            Arc::new(Self {
                screen: Box::new(screen),
                runner,
            }),
            channels,
        )
    }

    pub(crate) fn echo() -> (Arc<Self>, mpsc::UnboundedReceiver<RunnerChannel>) {
        Self::with_screen(|request| Box::pin(async move { Response::new(request.into_body()) }))
    }
}

impl MachineHandler for Handler {
    fn screen(&self, request: Request<LinkBody>) -> BoxFuture<'static, Response<LinkBody>> {
        (self.screen)(request)
    }

    fn runner(&self, channel: RunnerChannel) {
        let _ = self.runner.send(channel);
    }
}

pub(crate) struct Pair {
    pub(crate) host: HostConnection,
    pub(crate) machine: JoinHandle<LinkEnd>,
    pub(crate) status: StatusBoard,
    pub(crate) closer: LinkCloser,
}

pub(crate) async fn pair(handler: Arc<dyn MachineHandler>) -> Pair {
    let (machine_io, host_io) = duplex(8 * 1024);
    let status = board();
    let closer = LinkCloser::new();
    let machine = tokio::spawn(LinkMachine.serve(
        socket::client(machine_io),
        handler,
        status.clone(),
        closer.clone(),
    ));
    let host = LinkHost.connect(socket::server(host_io)).await.unwrap();
    Pair {
        host,
        machine,
        status,
        closer,
    }
}

pub(crate) fn board() -> StatusBoard {
    StatusBoard::new(ServeState::Starting, Some("main".into()))
}

pub(crate) fn from_chunks(chunks: impl Stream<Item = Bytes> + Send + 'static) -> LinkBody {
    StreamBody::new(chunks.map(|bytes| Ok(Frame::data(bytes)))).boxed_unsync()
}

pub(crate) fn chunks<const N: usize>(chunks: [Bytes; N]) -> LinkBody {
    from_chunks(stream::iter(chunks))
}

pub(crate) fn full(bytes: &'static [u8]) -> LinkBody {
    Full::new(Bytes::from_static(bytes))
        .map_err(|never| match never {})
        .boxed_unsync()
}

pub(crate) fn empty() -> LinkBody {
    Empty::new().map_err(|never| match never {}).boxed_unsync()
}
