//! The heartbeat deadline and the first close request share one state.

use std::time::Duration;

use tokio::sync::watch;
use tokio::time::Instant;

use super::{Close, CloseCode, LinkEnd, Lost};

#[derive(Clone, Debug)]
pub(crate) struct Lifecycle {
    state: watch::Sender<State>,
    timeout: Duration,
}

#[derive(Clone, Debug, Default)]
pub(super) struct State {
    pub(super) deadline: Option<Instant>,
    pub(super) closing: Option<CloseRequest>,
}

#[derive(Clone, Debug)]
pub(super) struct CloseRequest {
    pub(super) close: Close,
    pub(super) deadline: Instant,
    pub(super) drain_writes: bool,
}

impl CloseRequest {
    pub(super) fn immediate(code: CloseCode, deadline: Instant) -> Self {
        Self {
            close: Close {
                code,
                reason: String::new(),
            },
            deadline,
            drain_writes: false,
        }
    }

    pub(super) fn timed_out(&self) -> LinkEnd {
        LinkEnd::Lost(Lost::CloseTimeout {
            code: self.close.code,
        })
    }
}

impl Lifecycle {
    pub(crate) fn new(timeout: Duration) -> Self {
        Self {
            state: watch::Sender::new(State::default()),
            timeout,
        }
    }

    pub(crate) fn request_close(&self, close: Close, drain_writes: bool) {
        self.state.send_if_modified(|state| {
            if state.closing.is_some() {
                return false;
            }
            let deadline = *state.deadline.get_or_insert_with(|| self.next_deadline());
            state.closing = Some(CloseRequest {
                close,
                deadline,
                drain_writes,
            });
            true
        });
    }

    pub(crate) async fn closing(&self) {
        let _ = self
            .state
            .subscribe()
            .wait_for(|state| state.closing.is_some())
            .await;
    }

    pub(super) fn start(&self) {
        self.state.send_if_modified(|state| {
            if state.deadline.is_some() {
                return false;
            }
            state.deadline = Some(self.next_deadline());
            true
        });
    }

    pub(super) fn record_activity(&self) {
        self.state.send_if_modified(|state| {
            if state.closing.is_some() {
                return false;
            }
            state.deadline = Some(self.next_deadline());
            true
        });
    }

    pub(super) fn deadline(&self) -> Instant {
        self.state
            .borrow()
            .deadline
            .unwrap_or_else(|| self.next_deadline())
    }

    pub(super) fn subscribe(&self) -> watch::Receiver<State> {
        self.state.subscribe()
    }

    fn next_deadline(&self) -> Instant {
        Instant::now() + self.timeout
    }
}
