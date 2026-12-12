//! Independent command sends, queue order and the note dependency.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::pin::pin;
use std::task::Poll;

use futures_util::poll;
use tokio::sync::{oneshot, watch};

use super::super::fixtures::row;
use super::fixture::Fixture;

fn assert_messages_and_stops(sends: &[String]) {
    let messages: Vec<_> = sends
        .iter()
        .filter(|id| id.starts_with("message-"))
        .collect();
    assert_eq!(
        messages,
        ["message-z", "message-a"],
        "messages in queue order"
    );
    let mut stops: Vec<_> = sends.iter().filter(|id| id.starts_with("stop-")).collect();
    stops.sort();
    assert_eq!(stops, ["stop-a", "stop-z"], "both Stops reach the sender");
}

#[tokio::test]
async fn a_waiting_note_does_not_block_later_stops_or_messages() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("note-z", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([row(10, "note-z")]);
    {
        let mut run = pin!(fixture.pump.run(wake.subscribe()));
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(fixture.take_sends(), ["note-z"]);

        fixture.extend_queue([
            row(11, "note-a"),
            row(12, "message-z"),
            row(13, "stop-z"),
            row(14, "stop-a"),
            row(15, "message-a"),
        ]);
        wake.send_replace(());
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        let sends = fixture.take_sends();
        assert_messages_and_stops(&sends);
        assert_eq!(sends.len(), 4, "the later note must still wait");
        release.send(()).unwrap();
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(fixture.take_sends(), ["note-a"]);
    }

    assert_eq!(
        poll!(pin!(fixture.pump.run(wake.subscribe()))),
        Poll::Pending
    );
    let sends = fixture.take_sends();
    assert_messages_and_stops(&sends);
    let notes: Vec<_> = sends.iter().filter(|id| id.starts_with("note-")).collect();
    assert_eq!(notes, ["note-z", "note-a"], "notes in the new channel");
    assert_eq!(sends.len(), 6, "all waiting rows replay in the new channel");
}

#[tokio::test]
async fn a_waiting_message_does_not_block_a_later_stop() {
    let (_release, held) = oneshot::channel();
    let fixture = Fixture::new("message-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([row(10, "message-first")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["message-first"]);

    fixture.extend_queue([row(11, "message-next"), row(12, "stop-turn")]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["stop-turn"],
        "Stop must reach the sender while the first message waits"
    );
}

#[tokio::test]
async fn a_note_waits_for_its_turn_and_sends_after_the_turn_goes_out() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("turn-second", held);
    let wake = watch::Sender::new(());
    let mut unrelated = row(12, "note-other");
    unrelated.turn_id = "turn-other".into();
    fixture.extend_queue([
        row(10, "turn-first"),
        row(11, "turn-second"),
        unrelated,
        row(13, "note-turn"),
        row(14, "stop-turn"),
    ]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    let mut before_release = fixture.take_sends();
    before_release.sort();
    assert_eq!(
        before_release,
        ["note-other", "stop-turn", "turn-first", "turn-second"],
        "only the note for the pending turn must wait"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["note-turn"],
        "turn completion must wake its note without a new queue write"
    );
}
