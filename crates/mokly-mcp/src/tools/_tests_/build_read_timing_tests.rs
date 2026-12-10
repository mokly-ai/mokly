//! Build state reads that stay pending on the paused clock.

#![allow(clippy::unwrap_used)]

use std::future::pending;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use serde_json::json;
use tokio::sync::oneshot;
use tokio::time::{Instant, advance, sleep_until};

use crate::BoxFuture;
use crate::serve::ServeError;
use crate::tools::ToolOutput;
use crate::tools::support::{answer, build_call, build_reply, poll_call, state, waiting};

#[tokio::test(start_paused = true)]
async fn a_reply_started_before_the_quiet_second_ends_does_not_confirm_it() {
    let (release, receive) = oneshot::channel();
    let receive = Arc::new(Mutex::new(Some(receive)));
    let request = receive.clone();
    let mut call = build_call(move |ms| match ms {
        0..250 => build_reply(Ok(state(
            json!({"rebuild": {"number": 1, "state": "succeeded"}}),
        ))),
        250 => {
            let held = request.lock().unwrap().take().unwrap();
            let snapshot = state(json!({"rebuild": {"number": 1, "state": "succeeded"}}));
            Box::pin(async move {
                held.await.unwrap();
                Ok(snapshot)
            })
        }
        251..1_850 => build_reply(Ok(state(
            json!({"rebuild": {"number": 2, "state": "running"}}),
        ))),
        _ => build_reply(Ok(state(
            json!({"rebuild": {"number": 2, "state": "succeeded"}}),
        ))),
    });
    waiting(&mut call, 1).await;
    assert!(poll_call(&mut call).await.is_pending());
    assert!(
        receive.lock().unwrap().is_none(),
        "the second read did not start"
    );
    advance(Duration::from_millis(1100)).await;
    release.send(()).unwrap();
    let released = poll_call(&mut call).await;
    assert!(
        released.is_pending(),
        "a stale reply settled the call: {released:?}"
    );
    let answer = answer(call.await);
    assert_eq!(answer["settled"], true);
    assert_eq!(
        answer["rebuild"],
        json!({"number": 2, "state": "succeeded"})
    );
}

/// Poll just before the limit and again at it.
async fn at_deadline(mut call: BoxFuture<'static, ToolOutput>) -> Poll<ToolOutput> {
    waiting(&mut call, 239).await;
    assert!(
        poll_call(&mut call).await.is_pending(),
        "answered before the last read could wait"
    );
    advance(Duration::from_millis(249)).await;
    assert!(
        poll_call(&mut call).await.is_pending(),
        "answered before 60 seconds"
    );
    advance(Duration::from_millis(1)).await;
    poll_call(&mut call).await
}

async fn read_still_pending(previous: Option<Vec<u8>>) -> Poll<ToolOutput> {
    let held = Arc::new(AtomicBool::new(false));
    let started = held.clone();
    let call = build_call(move |ms| {
        if ms >= 59_750 {
            started.store(true, Ordering::Relaxed);
            return Box::pin(pending());
        }
        build_reply(
            previous
                .clone()
                .ok_or(ServeError::BuildStateStatus { status: 503 }),
        )
    });
    let result = at_deadline(call).await;
    assert!(
        held.load(Ordering::Relaxed),
        "the final read did not start before the deadline"
    );
    result
}

#[tokio::test(start_paused = true)]
async fn a_read_still_pending_at_the_limit_gives_the_last_state_at_60_seconds() {
    let state = state(json!({"revision": 23, "rebuild": {"number": 4, "state": "running"}}));
    assert_eq!(
        read_still_pending(Some(state)).await.map(answer),
        Poll::Ready(
            json!({"settled": false, "revision": 23, "rebuild": {"number": 4, "state": "running"}, "failedViews": [], "pendingViews": []})
        )
    );
}

#[tokio::test(start_paused = true)]
async fn a_read_still_pending_after_only_503_replies_gives_the_not_ready_error_at_60_seconds() {
    assert_eq!(
        read_still_pending(None).await,
        Poll::Ready(ToolOutput::error(
            "Serve was not ready in 60 seconds.".into()
        ))
    );
}

#[tokio::test(start_paused = true)]
async fn a_reply_at_the_limit_loses_to_the_deadline() {
    let deadline = Instant::now() + Duration::from_secs(60);
    let call = build_call(move |ms| match ms {
        0..58_750 => build_reply(Ok(state(
            json!({"rebuild": {"number": 1, "state": "running"}}),
        ))),
        58_750..59_750 => build_reply(Ok(state(
            json!({"rebuild": {"number": 1, "state": "succeeded"}}),
        ))),
        _ => Box::pin(async move {
            sleep_until(deadline).await;
            Ok(state(
                json!({"revision": 8, "rebuild": {"number": 1, "state": "succeeded"}}),
            ))
        }),
    });
    assert_eq!(
        at_deadline(call).await.map(answer),
        Poll::Ready(
            json!({"settled": false, "revision": 7, "rebuild": {"number": 1, "state": "succeeded"}, "failedViews": [], "pendingViews": []})
        )
    );
}
