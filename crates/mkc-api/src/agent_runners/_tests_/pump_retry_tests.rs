//! Queue read and command send retry on the relay wake or the retry delay.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use mkc_store_interface::error;
use runner_receiver::{Error, StoreError};
use tokio::sync::watch;
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::fixtures::{SANDBOX, row};
use super::super::queue::CommandQueueMock;
use super::CommandPump;
use super::fixture::{Sends, live_queue, open_message, open_stop, seal};

#[tokio::test(start_paused = true)]
async fn retries_a_failed_send_and_continues_on_the_next_wake() {
    let sends = Sends::default();
    let retries = AtomicUsize::new(0);
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue: Arc::new(Unimock::new(
            CommandQueueMock::waiting
                .each_call(matching!(&SANDBOX))
                .answers(&|_, _| Ok(vec![row(10, "c"), row(11, "a"), row(12, "b")])),
        )),
        seal: seal(open_message),
        sender: sends.recording(move |id| {
            if id == "a" && retries.fetch_add(1, Ordering::Relaxed) == 0 {
                Err(Error::Store(StoreError))
            } else {
                Ok(())
            }
        }),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["c", "a"]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["a", "b"]);
}

#[tokio::test(start_paused = true)]
async fn a_stop_retries_on_its_own_delay() {
    let waiting = Arc::new(Mutex::new(vec![row(10, "first")]));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue: live_queue(waiting.clone()),
        seal: seal(open_stop),
        sender: sends.recording(|_| Err(Error::Store(StoreError))),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["first"]);

    waiting.lock().unwrap().push(row(11, "other"));
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    let mut attempted = sends.take();
    attempted.sort();
    assert_eq!(
        attempted,
        ["first", "other"],
        "a relay wake retries the first Stop"
    );

    time::advance(Duration::from_secs(1)).await;
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        sends.take(),
        ["other"],
        "the other Stop's retry read must not retry the first Stop early"
    );

    time::advance(Duration::from_secs(1)).await;
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        sends.take(),
        ["first"],
        "the first Stop retries after its own delay"
    );
}

#[tokio::test(start_paused = true)]
async fn doubles_failed_read_retry_delays_up_to_thirty_seconds() {
    let reads = Arc::new(AtomicUsize::new(0));
    let queue = Arc::new(Unimock::new(
        CommandQueueMock::waiting
            .each_call(matching!(&SANDBOX))
            .answers_arc({
                let reads = reads.clone();
                Arc::new(move |_, _| {
                    if reads.fetch_add(1, Ordering::Relaxed) < 7 {
                        Err(error::Error::internal_message("test read failure"))
                    } else {
                        Ok(vec![row(10, "c")])
                    }
                })
            }),
    ));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue,
        seal: seal(open_stop),
        sender: sends.recording(|_| Ok(())),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    for (i, delay) in [1, 2, 4, 8, 16, 30, 30].into_iter().enumerate() {
        time::advance(Duration::from_secs(delay - 1)).await;
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(reads.load(Ordering::Relaxed), i + 1);
        time::advance(Duration::from_secs(1)).await;
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(reads.load(Ordering::Relaxed), i + 2);
    }
    assert_eq!(sends.take(), ["c"]);
}
