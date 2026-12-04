//! Runner retry timing on a paused clock.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use axum::http::StatusCode;
use futures_util::poll;
use mokly_link::host::HostLinkMock;
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::test_support::held;
use super::{ChannelError, LinkTimings, oneshot, run_runner};

#[tokio::test(start_paused = true)]
async fn runner_backs_off_after_refusals_and_stops_on_closed() {
    let attempts = Arc::new(AtomicUsize::new(0));
    let count = attempts.clone();
    let host = Unimock::new(
        HostLinkMock::open_runner
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let attempt = count.fetch_add(1, Ordering::SeqCst);
                Box::pin(async move {
                    Err(if attempt < 2 {
                        ChannelError::Refused {
                            status: StatusCode::CONFLICT,
                        }
                    } else {
                        ChannelError::Closed
                    })
                })
            })),
    );
    let handler = Unimock::new(());
    let (opened, mut first) = oneshot::channel();
    let mut runner = pin!(run_runner(
        &host,
        &handler,
        held(),
        opened,
        LinkTimings::default()
    ));
    assert!(poll!(runner.as_mut()).is_pending());
    assert_eq!(first.try_recv(), Ok(()));
    assert_eq!(attempts.load(Ordering::SeqCst), 1);

    time::advance(Duration::from_millis(999)).await;
    assert!(poll!(runner.as_mut()).is_pending());
    assert_eq!(attempts.load(Ordering::SeqCst), 1);
    time::advance(Duration::from_millis(1)).await;
    assert!(poll!(runner.as_mut()).is_pending());
    assert_eq!(attempts.load(Ordering::SeqCst), 2);
    time::advance(Duration::from_secs(1)).await;
    assert!(poll!(runner.as_mut()).is_pending());
    assert_eq!(attempts.load(Ordering::SeqCst), 2);
    time::advance(Duration::from_secs(1)).await;
    assert!(poll!(runner.as_mut()).is_ready());
    assert_eq!(attempts.load(Ordering::SeqCst), 3);
}
