//! Streaming bodies and byte channels carried over HTTP/2.

use std::future::Future;
use std::io;
use std::pin::Pin;
use std::task::{Context, Poll};

use bytes::Bytes;
use futures_util::{StreamExt, TryStreamExt};
use http_body::{Body, Frame, SizeHint};
use http_body_util::combinators::UnsyncBoxBody;
use http_body_util::{BodyExt, Empty, StreamBody};
use hyper::body::Incoming;
use hyper::rt::Executor;
use tokio::io::{AsyncRead, AsyncWrite, DuplexStream, duplex};
use tokio_util::io::{ReaderStream, StreamReader};
use tokio_util::sync::CancellationToken;

/// A streaming HTTP body error.
pub type BodyError = Box<dyn std::error::Error + Send + Sync>;

/// The streaming body type for requests and responses on the link.
pub type LinkBody = UnsyncBoxBody<Bytes, BodyError>;

/// The two byte directions of a runner stream.
pub struct RunnerChannel {
    /// Read the peer's body bytes.
    pub reader: Box<dyn AsyncRead + Send + Unpin>,
    /// Write body bytes. On the host, shutdown or drop ends the request body.
    /// On the machine, it ends the whole channel.
    pub writer: Box<dyn AsyncWrite + Send + Unpin>,
}

impl RunnerChannel {
    pub(crate) fn new(body: LinkBody, writer: DuplexStream) -> Self {
        let data = body.into_data_stream().map(|result| match result {
            Ok(bytes) => Ok(bytes),
            Err(error) => Err(io::Error::other(error)),
        });
        Self {
            reader: Box::new(StreamReader::new(data)),
            writer: Box::new(writer),
        }
    }
}

const RUNNER_CHUNK: usize = 16 * 1024;
const RUNNER_BUFFER: usize = RUNNER_CHUNK;

pub(crate) fn runner_body() -> (DuplexStream, LinkBody) {
    let (writer, reader) = duplex(RUNNER_BUFFER);
    let stream = ReaderStream::with_capacity(reader, RUNNER_CHUNK)
        .map_ok(Frame::data)
        .map(|frame| -> Result<Frame<Bytes>, BodyError> { Ok(frame?) });
    (writer, StreamBody::new(stream).boxed_unsync())
}

pub(crate) fn empty_body() -> LinkBody {
    Empty::new().map_err(|never| match never {}).boxed_unsync()
}

pub(crate) fn incoming_body(body: Incoming) -> LinkBody {
    IncomingBody(body).boxed_unsync()
}

struct IncomingBody(Incoming);

impl Body for IncomingBody {
    type Data = Bytes;
    type Error = BodyError;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, BodyError>>> {
        Pin::new(&mut self.0)
            .poll_frame(cx)
            .map(|frame| frame.map(|value| Ok(value?)))
    }

    fn is_end_stream(&self) -> bool {
        self.0.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.0.size_hint()
    }
}

/// Cancel Hyper's spawned stream tasks when their owning link ends.
#[derive(Clone)]
pub(crate) struct LinkExecutor(pub(crate) CancellationToken);

impl<F: Future + Send + 'static> Executor<F> for LinkExecutor {
    fn execute(&self, future: F) {
        let token = self.0.clone();
        tokio::spawn(async move {
            token.run_until_cancelled(future).await;
        });
    }
}
