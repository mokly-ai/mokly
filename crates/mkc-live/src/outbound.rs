//! Outbound messages, overflow recovery and the shutdown close signal.

use std::collections::VecDeque;
use std::num::NonZeroUsize;
use std::sync::Arc;
use std::task::Poll;

use mkc_live_interface::messages::ServerMessage;
use parking_lot::Mutex;
use tokio::sync::Notify;

/// The WebSocket close code for replica shutdown.
pub const SHUTDOWN_CLOSE_CODE: u16 = 1001;

/// The next item for the route to send to a project socket.
#[derive(Debug, PartialEq)]
pub enum Outbound {
    /// Serialize this message as a text frame.
    Message(Arc<ServerMessage>),
    /// Send a close frame with this code.
    Close(u16),
}

pub(super) enum QueueRead {
    Outbound(Option<Outbound>),
    Overflow,
}

pub(super) struct OutboundQueue {
    capacity: NonZeroUsize,
    ready: Notify,
    state: Mutex<QueueState>,
}

#[derive(Default)]
struct QueueState {
    messages: VecDeque<Arc<ServerMessage>>,
    overflowed: bool,
    close: CloseState,
}

#[derive(Default)]
enum CloseState {
    #[default]
    Open,
    Pending,
    Sent,
}

impl OutboundQueue {
    pub(super) fn new(capacity: NonZeroUsize) -> Self {
        Self {
            capacity,
            ready: Notify::new(),
            state: Mutex::default(),
        }
    }

    pub(super) fn send(&self, message: Arc<ServerMessage>) {
        {
            let mut state = self.state.lock();
            if state.overflowed || state.messages.len() == self.capacity.get() {
                state.overflowed = true;
                return;
            }
            state.messages.push_back(message);
        }
        self.ready.notify_one();
    }

    /// Queue both messages together so later deltas follow the snapshot.
    pub(super) fn send_resync(
        &self,
        resync: Arc<ServerMessage>,
        snapshot: impl FnOnce() -> Arc<ServerMessage>,
    ) {
        {
            let mut state = self.state.lock();
            if state.overflowed || self.capacity.get() - state.messages.len() < 2 {
                state.overflowed = true;
            } else {
                state.messages.push_back(resync);
                state.messages.push_back(snapshot());
            }
        }
        self.ready.notify_one();
    }

    /// Capture the recovery snapshot in the hub lock before accepting later deltas.
    pub(super) fn recover(&self, snapshot: Arc<ServerMessage>) {
        let mut state = self.state.lock();
        state.messages.push_back(snapshot);
        state.overflowed = false;
    }

    pub(super) fn close(&self) {
        {
            let mut state = self.state.lock();
            state.close = CloseState::Pending;
            state.messages.clear();
        }
        self.ready.notify_one();
    }

    pub(super) async fn recv(&self) -> QueueRead {
        loop {
            if let Poll::Ready(item) = self.take() {
                return item;
            }
            self.ready.notified().await;
        }
    }

    fn take(&self) -> Poll<QueueRead> {
        let mut state = self.state.lock();
        match state.close {
            CloseState::Pending => {
                state.close = CloseState::Sent;
                let close = Some(Outbound::Close(SHUTDOWN_CLOSE_CODE));
                return Poll::Ready(QueueRead::Outbound(close));
            }
            CloseState::Sent => return Poll::Ready(QueueRead::Outbound(None)),
            CloseState::Open => {}
        }
        if let Some(message) = state.messages.pop_front() {
            Poll::Ready(QueueRead::Outbound(Some(Outbound::Message(message))))
        } else if state.overflowed {
            Poll::Ready(QueueRead::Overflow)
        } else {
            Poll::Pending
        }
    }
}
