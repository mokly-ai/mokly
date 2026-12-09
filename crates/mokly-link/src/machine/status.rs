//! Publish state snapshots and queue updates for each open status stream.

use std::collections::VecDeque;
use std::pin::Pin;
use std::sync::{Arc, Weak};
use std::task::{Context, Poll};

use bytes::Bytes;
use futures_util::task::AtomicWaker;
use http_body::{Body, Frame};
use parking_lot::Mutex;
use tokio_util::sync::CancellationToken;

use crate::channel::BodyError;
use crate::wire::Branch;
use crate::wire::status::{ServeState, StatusLine};

use super::body::ServerData;

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod status_tests;

const STATUS_QUEUE: usize = 32;

/// Shared current status for the command and its open status channels.
#[derive(Clone)]
pub struct StatusBoard(Arc<Mutex<Board>>);

impl StatusBoard {
    /// Set the initial serve and branch lines.
    pub fn new(serve: ServeState, branch: Option<Branch>) -> Self {
        Self(Arc::new(Mutex::new(Board {
            serve: encode(StatusLine::Serve(serve)),
            branch: encode(StatusLine::Branch(branch)),
            goodbye: None,
            subscribers: Vec::new(),
        })))
    }

    /// Publish the current serve state while the status sequence is open.
    pub fn set_serve(&self, serve: ServeState) {
        self.0.lock().publish(StatusLine::Serve(serve));
    }

    /// Publish the current branch while the status sequence is open.
    pub fn set_branch(&self, branch: Option<Branch>) {
        self.0.lock().publish(StatusLine::Branch(branch));
    }

    /// End status publication with one final goodbye on every channel.
    pub fn goodbye(&self) {
        self.0.lock().publish(StatusLine::Goodbye);
    }

    fn subscribe(&self) -> StatusBody {
        let mut board = self.0.lock();
        let queue = Arc::new(StatusQueue {
            pending: Mutex::new(Pending {
                initial: board.snapshot().collect(),
                goodbye: board.goodbye.clone(),
                ..Pending::default()
            }),
            ..StatusQueue::default()
        });
        board.subscribers.retain(|queue| queue.strong_count() > 0);
        board.subscribers.push(Arc::downgrade(&queue));
        StatusBody { queue }
    }
}

fn encode(line: StatusLine) -> Option<Bytes> {
    match line.encode() {
        Ok(bytes) => Some(bytes),
        Err(error) => {
            tracing::warn!(%error, "could not publish status line");
            None
        }
    }
}

struct Board {
    serve: Option<Bytes>,
    branch: Option<Bytes>,
    goodbye: Option<Bytes>,
    subscribers: Vec<Weak<StatusQueue>>,
}

impl Board {
    fn snapshot(&self) -> impl Iterator<Item = Bytes> + Clone + use<> {
        [self.serve.clone(), self.branch.clone()]
            .into_iter()
            .flatten()
    }

    fn publish(&mut self, line: StatusLine) {
        if self.goodbye.is_some() {
            return;
        }
        let goodbye = matches!(line, StatusLine::Goodbye);
        let current = match &line {
            StatusLine::Serve(_) => &mut self.serve,
            StatusLine::Branch(_) => &mut self.branch,
            StatusLine::Goodbye => &mut self.goodbye,
        };
        let Some(bytes) = encode(line) else {
            return;
        };
        *current = Some(bytes.clone());

        let snapshot = self.snapshot();
        self.subscribers.retain(|queue| {
            let Some(queue) = queue.upgrade() else {
                return false;
            };
            queue.push(&bytes, snapshot.clone(), goodbye);
            true
        });
    }
}

#[derive(Default)]
pub(super) struct StatusSlot(Mutex<Weak<StatusQueue>>);

impl StatusSlot {
    pub(super) fn current(&self) -> Option<Arc<StatusQueue>> {
        self.0.lock().upgrade()
    }

    pub(super) fn open(&self, board: &StatusBoard) -> Option<StatusBody> {
        let mut active = self.0.lock();
        if active
            .upgrade()
            .is_some_and(|queue| !queue.pending.lock().dropped)
        {
            return None;
        }
        let body = board.subscribe();
        *active = Arc::downgrade(&body.queue);
        Some(body)
    }
}

#[derive(Default)]
pub(super) struct StatusQueue {
    pending: Mutex<Pending>,
    reader: AtomicWaker,
    drained: CancellationToken,
}

#[derive(Default)]
struct Pending {
    initial: VecDeque<Bytes>,
    in_flight: usize,
    updates: VecDeque<Bytes>,
    goodbye: Option<Bytes>,
    closing: bool,
    dropped: bool,
}

impl StatusQueue {
    fn push(&self, bytes: &Bytes, snapshot: impl Iterator<Item = Bytes>, goodbye: bool) {
        {
            let mut pending = self.pending.lock();
            if pending.closing || pending.dropped {
                return;
            }
            let full = pending.updates.len() == STATUS_QUEUE;
            if full {
                pending.updates.clear();
                pending.updates.extend(snapshot);
            }
            if goodbye {
                pending.goodbye = Some(bytes.clone());
            } else if !full {
                pending.updates.push_back(bytes.clone());
            }
        }
        self.reader.wake();
    }

    pub(super) async fn drain(&self) {
        let ready = {
            let mut pending = self.pending.lock();
            pending.closing = true;
            pending.is_drained()
        };
        if ready {
            self.drained.cancel();
        }
        self.drained.cancelled().await;
    }

    fn next(&self, cx: &Context<'_>) -> Option<Bytes> {
        self.reader.register(cx.waker());
        let mut pending = self.pending.lock();
        let bytes = pending
            .initial
            .pop_front()
            .or_else(|| pending.updates.pop_front())
            .or_else(|| pending.goodbye.take())?;
        pending.in_flight += 1;
        Some(bytes)
    }
}

impl Pending {
    fn is_drained(&self) -> bool {
        self.dropped
            || (self.closing
                && self.in_flight == 0
                && self.initial.is_empty()
                && self.updates.is_empty()
                && self.goodbye.is_none())
    }
}

pub(super) struct StatusWrite(Arc<StatusQueue>);

impl Drop for StatusWrite {
    fn drop(&mut self) {
        let ready = {
            let mut pending = self.0.pending.lock();
            pending.in_flight -= 1;
            pending.is_drained()
        };
        if ready {
            self.0.drained.cancel();
        }
    }
}

pub(super) struct StatusBody {
    queue: Arc<StatusQueue>,
}

impl Body for StatusBody {
    type Data = ServerData;
    type Error = BodyError;

    fn poll_frame(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<ServerData>, BodyError>>> {
        let Some(bytes) = self.queue.next(cx) else {
            return Poll::Pending;
        };
        let data = ServerData::status(bytes, StatusWrite(self.queue.clone()));
        Poll::Ready(Some(Ok(Frame::data(data))))
    }
}

impl Drop for StatusBody {
    fn drop(&mut self) {
        self.queue.pending.lock().dropped = true;
        self.queue.drained.cancel();
    }
}
