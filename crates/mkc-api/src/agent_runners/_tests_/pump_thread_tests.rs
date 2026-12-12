//! A pending command on one runner thread leaves the other threads free to send.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::task::Poll;

use futures_util::poll;
use tokio::sync::{oneshot, watch};

use super::fixture::{Fixture, thread_row};

#[tokio::test]
async fn a_waiting_stop_does_not_block_a_stop_on_another_thread() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("stop-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([thread_row(10, "stop-first", "thread-1", "turn-1")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["stop-first"]);

    fixture.extend_queue([thread_row(11, "stop-other", "thread-2", "turn-2")]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["stop-other"],
        "the second thread's Stop must send while the first Stop waits"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert!(fixture.take_sends().is_empty());
}

#[tokio::test]
async fn a_waiting_note_does_not_block_a_note_on_another_thread() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("note-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([thread_row(10, "note-first", "thread-1", "turn-1")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["note-first"]);

    fixture.extend_queue([
        thread_row(11, "note-next", "thread-1", "turn-3"),
        thread_row(12, "note-other", "thread-2", "turn-2"),
    ]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["note-other"],
        "only the second thread's note must send while the first note waits"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["note-next"]);
}

#[tokio::test]
async fn a_note_waiting_for_its_turn_does_not_block_another_threads_note() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("turn-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([
        thread_row(10, "turn-first", "thread-1", "turn-1"),
        thread_row(11, "note-first", "thread-1", "turn-1"),
        thread_row(12, "note-next", "thread-1", "turn-3"),
    ]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["turn-first"],
        "the first thread's notes must wait for the earlier turn"
    );

    fixture.extend_queue([
        thread_row(13, "turn-other", "thread-2", "turn-2"),
        thread_row(14, "note-other", "thread-2", "turn-2"),
    ]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["turn-other", "note-other"],
        "the second thread's note must send after its own turn"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["note-first", "note-next"]);
}

#[tokio::test]
async fn ordinary_commands_send_in_order_without_waiting_for_another_thread() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("message-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([thread_row(10, "message-first", "thread-1", "turn-1")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["message-first"]);

    fixture.extend_queue([
        thread_row(11, "message-z1", "thread-1", "turn-3"),
        thread_row(12, "message-z2", "thread-2", "turn-2"),
        thread_row(13, "message-a1", "thread-1", "turn-3"),
        thread_row(14, "message-a2", "thread-2", "turn-2"),
    ]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["message-z2", "message-a2"],
        "the second thread must send in queue order while the first thread waits"
    );

    fixture.extend_queue([thread_row(15, "message-new", "thread-2", "turn-2")]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["message-new"],
        "a new row must restart the second thread's empty queue"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["message-z1", "message-a1"]);
}

#[tokio::test]
async fn a_command_that_spends_no_slot_does_not_wait_for_a_stop() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("stop-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([thread_row(10, "stop-first", "thread-1", "turn-1")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["stop-first"]);

    fixture.extend_queue([thread_row(11, "deny-request", "thread-2", "turn-2")]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["deny-request"],
        "the secret denial must send while the Stop waits"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert!(fixture.take_sends().is_empty());
}
