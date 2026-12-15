//! Give one machine runner channel ownership of both directions and the slot.

use std::io;
use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll};

use bytes::Bytes;
use futures_util::task::AtomicWaker;
use http_body::{Body, Frame};
use http_body_util::BodyExt;
use hyper::body::Incoming;
use parking_lot::Mutex;
use tokio::io::{AsyncRead, ReadBuf};

use crate::channel::{BodyError, LinkBody, RunnerChannel, incoming_body, runner_body};

#[derive(Default)]
pub(super) struct RunnerSlot(Arc<AtomicBool>);

impl RunnerSlot {
    pub(super) fn open(&self, request: Incoming) -> Option<(RunnerChannel, LinkBody)> {
        if self.0.swap(true, Ordering::AcqRel) {
            return None;
        }
        let (writer, output) = runner_body();
        let mut channel = RunnerChannel::new(incoming_body(request), writer);
        let state = Arc::new(RequestState {
            body: Mutex::new(Some(channel.reader)),
            reader: AtomicWaker::new(),
        });
        channel.reader = Box::new(RequestReader(state.clone()));
        let lease = RunnerLease {
            active: self.0.clone(),
            state,
        };
        Some((
            channel,
            RunnerBody {
                output,
                lease: Some(lease),
            }
            .boxed_unsync(),
        ))
    }
}

type BoxReader = Box<dyn AsyncRead + Send + Unpin>;

struct RequestState {
    body: Mutex<Option<BoxReader>>,
    reader: AtomicWaker,
}

impl RequestState {
    fn end(&self) {
        {
            let _body = self.body.lock().take();
        }
        self.reader.wake();
    }
}

struct RequestReader(Arc<RequestState>);

impl AsyncRead for RequestReader {
    fn poll_read(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        self.0.reader.register(cx.waker());
        match self.0.body.lock().as_mut() {
            Some(body) => Pin::new(body).poll_read(cx, buf),
            None => Poll::Ready(Ok(())),
        }
    }
}

impl Drop for RequestReader {
    fn drop(&mut self) {
        self.0.end();
    }
}

struct RunnerLease {
    active: Arc<AtomicBool>,
    state: Arc<RequestState>,
}

impl Drop for RunnerLease {
    fn drop(&mut self) {
        self.state.end();
        self.active.store(false, Ordering::Release);
    }
}

struct RunnerBody {
    output: LinkBody,
    lease: Option<RunnerLease>,
}

impl Body for RunnerBody {
    type Data = Bytes;
    type Error = BodyError;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, BodyError>>> {
        let frame = Pin::new(&mut self.output).poll_frame(cx);
        if matches!(frame, Poll::Ready(None | Some(Err(_)))) {
            self.lease = None;
        }
        frame
    }
}
