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
use crate::wire::status::{ServeState, StatusLine};

use super::body::ServerData;

const STATUS_QUEUE: usize = 32;

/// Shared current status for the command and its open status channels.
#[derive(Clone)]
pub struct StatusBoard(Arc<Mutex<Board>>);

impl StatusBoard {
    /// Set the initial serve and branch lines.
    pub fn new(serve: ServeState, branch: Option<String>) -> Self {
        Self(Arc::new(Mutex::new(Board {
            serve: encode(StatusLine::Serve(serve)),
            branch: encode(StatusLine::Branch(branch)),
            subscribers: Vec::new(),
        })))
    }

    /// Publish a new serve line.
    pub fn set_serve(&self, serve: ServeState) {
        if let Some(bytes) = encode(StatusLine::Serve(serve)) {
            let mut board = self.0.lock();
            board.serve = Some(bytes.clone());
            board.publish(Update {
                bytes,
                goodbye: false,
            });
        }
    }

    /// Publish a new branch line.
    pub fn set_branch(&self, branch: Option<String>) {
        if let Some(bytes) = encode(StatusLine::Branch(branch)) {
            let mut board = self.0.lock();
            board.branch = Some(bytes.clone());
            board.publish(Update {
                bytes,
                goodbye: false,
            });
        }
    }

    /// Publish a goodbye line to the channels that are open.
    pub fn goodbye(&self) {
        if let Some(bytes) = encode(StatusLine::Goodbye) {
            self.0.lock().publish(Update {
                bytes,
                goodbye: true,
            });
        }
    }

    fn subscribe(&self) -> StatusBody {
        let mut board = self.0.lock();
        let queue = Arc::new(StatusQueue {
            pending: Mutex::new(Pending {
                initial: board.snapshot().collect(),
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
    subscribers: Vec<Weak<StatusQueue>>,
}

impl Board {
    fn snapshot(&self) -> impl Iterator<Item = Bytes> + Clone + use<> {
        [self.serve.clone(), self.branch.clone()]
            .into_iter()
            .flatten()
    }

    fn publish(&mut self, update: Update) {
        let snapshot = self.snapshot();
        self.subscribers.retain(|queue| {
            let Some(queue) = queue.upgrade() else {
                return false;
            };
            queue.push(&update, snapshot.clone());
            true
        });
    }
}

#[derive(Clone)]
struct Update {
    bytes: Bytes,
    goodbye: bool,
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
    updates: VecDeque<Update>,
    closing: bool,
    dropped: bool,
}

impl StatusQueue {
    fn push(&self, update: &Update, snapshot: impl Iterator<Item = Bytes>) {
        {
            let mut pending = self.pending.lock();
            if pending.closing || pending.dropped {
                return;
            }
            if pending.updates.len() == STATUS_QUEUE {
                let goodbye = pending
                    .updates
                    .iter()
                    .rev()
                    .find(|entry| entry.goodbye)
                    .cloned();
                pending.updates.clear();
                pending.updates.extend(snapshot.map(|bytes| Update {
                    bytes,
                    goodbye: false,
                }));
                let goodbye = if update.goodbye {
                    Some(update.clone())
                } else {
                    goodbye
                };
                pending.updates.extend(goodbye);
            } else {
                pending.updates.push_back(update.clone());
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
            .or_else(|| pending.updates.pop_front().map(|update| update.bytes))?;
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
                && self.updates.is_empty())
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
