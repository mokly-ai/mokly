//! Exercise the copy window from an outside shutdown request.

use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::task::Poll;

use async_trait::async_trait;
use futures_util::poll;
use mokly_sidecar::workers::Clock;
use tokio::sync::mpsc;

use super::{Stop, StopSignals};

#[tokio::test]
async fn host_outside_stop_counts_as_the_first_signal() {
    let clock = Arc::new(SetClock(AtomicU64::new(2_000)));
    let stop = Stop::with_clock(clock.clone());
    let (send, receive) = mpsc::unbounded_channel();
    let mut signals = Signals(receive);
    let mut follow = pin!(stop.follow(&mut signals));
    assert_eq!(poll!(&mut follow), Poll::Pending);

    stop.request();
    clock.0.store(3_250, Ordering::SeqCst);
    send.send(2_999).unwrap();
    assert_eq!(poll!(&mut follow), Poll::Pending);
    assert!(!stop.forced.is_cancelled(), "999 ms is still the same stop");

    send.send(3_000).unwrap();
    assert_eq!(poll!(&mut follow), Poll::Ready(()));
    assert!(stop.forced.is_cancelled(), "1,000 ms forces the end");
}

struct SetClock(AtomicU64);

impl Clock for SetClock {
    fn now_ms(&self) -> u64 {
        self.0.load(Ordering::SeqCst)
    }
}

struct Signals(mpsc::UnboundedReceiver<u64>);

#[async_trait]
impl StopSignals for Signals {
    async fn next(&mut self) -> Option<u64> {
        self.0.recv().await
    }
}
