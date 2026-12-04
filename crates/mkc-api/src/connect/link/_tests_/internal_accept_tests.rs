//! Internal listener recovery and shutdown during an accept failure.

#![allow(clippy::unwrap_used)]

use std::future::pending;
use std::io;
use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::test_support::state;
use super::InternalAcceptorMock;

#[tokio::test(start_paused = true)]
async fn internal_listener_keeps_accepting_and_stops_during_the_accept_wait() {
    let attempts = Arc::new(AtomicUsize::new(0));
    let calls = attempts.clone();
    let acceptor = Unimock::new(
        InternalAcceptorMock::accept
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let calls = calls.clone();
                Box::pin(async move {
                    match calls.fetch_add(1, Ordering::Relaxed) {
                        0 => Err(io::Error::other("too many open files")),
                        1 => Err(io::ErrorKind::ConnectionAborted.into()),
                        _ => pending().await,
                    }
                })
            })),
    );
    let listener = Arc::new(state(Unimock::new(())));
    let mut serving = pin!(listener.clone().serve_internal(&acceptor));

    let after_error = poll!(serving.as_mut());
    assert!(
        after_error.is_pending(),
        "listener exited on accept error: {after_error:?}"
    );
    assert_eq!(attempts.load(Ordering::Relaxed), 1);
    time::advance(Duration::from_secs(1)).await;
    assert!(poll!(serving.as_mut()).is_pending());
    assert_eq!(attempts.load(Ordering::Relaxed), 2);

    let socket_task = listener.tasks.token();
    let mut shutdown = pin!(listener.shut_down());
    assert!(poll!(shutdown.as_mut()).is_pending());
    assert!(matches!(poll!(serving.as_mut()), Poll::Ready(Ok(()))));
    assert_eq!(attempts.load(Ordering::Relaxed), 2);
    drop(socket_task);
    shutdown.await;
}
