//! The states that keep `build_errors` waiting or let it answer.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::poll_fn;
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use serde_json::{Value, json};
use tokio::time::{Instant, advance};
use unimock::{MockFn, Unimock, matching};

use crate::BoxFuture;
use crate::serve::{ServeError, ServeOrigin, ServeReaderMock};
use crate::tools::support::{state, tools};
use crate::tools::{Content, ToolName, ToolOutput, Tools};

/// Answer each read from the part of the timeline that the clock now names.
fn call(
    read: impl Fn(u128) -> Result<Vec<u8>, ServeError> + Send + Sync + 'static,
) -> BoxFuture<'static, ToolOutput> {
    let start = Instant::now();
    let serve = Unimock::new(
        ServeReaderMock::build_state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _: &ServeOrigin| {
                read(start.elapsed().as_millis())
            })),
    );
    tools(serve, Unimock::new(())).call(ToolName::BuildErrors, json!({}))
}

/// Check that the call is pending before each advance of the fake clock.
async fn waiting(call: &mut BoxFuture<'static, ToolOutput>, reads: usize) {
    for _ in 0..reads {
        let polled = poll_fn(|cx| Poll::Ready(call.as_mut().poll(cx))).await;
        assert!(polled.is_pending(), "the call answered early: {polled:?}");
        advance(Duration::from_millis(250)).await;
    }
}

fn answer(output: ToolOutput) -> Value {
    assert!(!output.is_error, "{output:?}");
    let [Content::Text { text }] = output.content.as_slice() else {
        panic!("expected one text: {output:?}");
    };
    serde_json::from_str(text).unwrap()
}

fn not_ready() -> ServeError {
    ServeError::BuildStateStatus { status: 503 }
}

#[tokio::test(start_paused = true)]
async fn a_settled_serve_answers_after_a_quiet_second_with_the_latest_revision() {
    let reads = Arc::new(Mutex::new(Vec::new()));
    let timed = reads.clone();
    let call = call(move |ms| {
        timed.lock().unwrap().push(ms);
        Ok(state(
            json!({"revision": 10 + u64::try_from(ms / 250).unwrap(), "laterField": true}),
        ))
    });
    assert_eq!(
        answer(call.await),
        json!({"settled": true, "revision": 14, "failedViews": [], "pendingViews": []})
    );
    assert_eq!(*reads.lock().unwrap(), [0, 250, 500, 750, 1000]);
}

#[tokio::test(start_paused = true)]
async fn a_waiting_then_running_rebuild_settles_after_it_succeeds() {
    let mut call = call(|ms| {
        let current = match ms {
            0..250 => "waiting",
            250..500 => "running",
            _ => "succeeded",
        };
        Ok(state(json!({"rebuild": {"number": 2, "state": current}})))
    });
    waiting(&mut call, 6).await;
    assert_eq!(
        answer(call.await),
        json!({"settled": true, "revision": 7, "rebuild": {"number": 2, "state": "succeeded"}, "failedViews": [], "pendingViews": []})
    );
}

#[tokio::test(start_paused = true)]
async fn a_rebuild_that_starts_during_the_quiet_second_restarts_the_wait() {
    let mut call = call(|ms| {
        let fields = match ms {
            0..500 => json!({}),
            500..750 => json!({"rebuild": {"number": 1, "state": "waiting"}}),
            _ => json!({"rebuild": {"number": 1, "state": "succeeded"}}),
        };
        Ok(state(fields))
    });
    waiting(&mut call, 7).await;
    assert_eq!(
        answer(call.await)["rebuild"],
        json!({"number": 1, "state": "succeeded"})
    );
}

#[tokio::test(start_paused = true)]
async fn a_new_finished_rebuild_number_restarts_the_quiet_second() {
    let mut call = call(|ms| {
        let number = if ms < 500 { 2 } else { 3 };
        Ok(state(
            json!({"rebuild": {"number": number, "state": "succeeded"}}),
        ))
    });
    waiting(&mut call, 6).await;
    assert_eq!(
        answer(call.await)["rebuild"],
        json!({"number": 3, "state": "succeeded"})
    );
}

#[tokio::test(start_paused = true)]
async fn pending_views_give_the_last_state_without_settling_at_the_limit() {
    let mut call = call(|ms| {
        let revision = if ms < 59_000 { 7 } else { 8 };
        Ok(state(
            json!({"revision": revision, "pendingViews": [{"path":"home","viewport":"mobile","colorScheme":"light"}]}),
        ))
    });
    let start = Instant::now();
    waiting(&mut call, 240).await;
    assert_eq!(
        answer(call.await),
        json!({"settled": false, "revision": 8, "failedViews": [], "pendingViews": [{"path":"home","viewport":"mobile","colorScheme":"light"}]})
    );
    assert_eq!(start.elapsed(), Duration::from_secs(60));
}

#[tokio::test(start_paused = true)]
async fn a_503_interrupts_the_quiet_second_and_a_later_200_can_settle() {
    let mut call = call(|ms| match ms {
        0..250 | 500..750 => Err(not_ready()),
        _ => Ok(state(json!({}))),
    });
    waiting(&mut call, 7).await;
    assert_eq!(
        answer(call.await),
        json!({"settled": true, "revision": 7, "failedViews": [], "pendingViews": []})
    );
}

#[tokio::test(start_paused = true)]
async fn only_503_responses_until_the_limit_give_the_not_ready_error() {
    let mut call = call(|_| Err(not_ready()));
    let start = Instant::now();
    waiting(&mut call, 240).await;
    assert_eq!(
        call.await,
        ToolOutput::error("Serve was not ready in 60 seconds.".into())
    );
    assert_eq!(start.elapsed(), Duration::from_secs(60));
}

#[tokio::test(start_paused = true)]
async fn a_503_at_the_limit_keeps_the_last_successful_read() {
    let mut call = call(|ms| {
        if ms == 0 {
            Ok(state(json!({"rebuild": {"number": 4, "state": "running"}})))
        } else {
            Err(not_ready())
        }
    });
    waiting(&mut call, 240).await;
    assert_eq!(
        answer(call.await),
        json!({"settled": false, "revision": 7, "rebuild": {"number": 4, "state": "running"}, "failedViews": [], "pendingViews": []})
    );
}
