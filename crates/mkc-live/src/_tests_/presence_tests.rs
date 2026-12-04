//! Socket-level admission, delivery and snapshots for the presence event kinds.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use mkc_live_interface::error::Error;
use mkc_live_interface::presence::{Participant, ParticipantKind};
use serde_json::{Value, json};
use tokio::time::advance;
use tracing::subscriber::with_default;
use tracing_subscriber::prelude::*;
use uuid::{Uuid, Version};

use crate::connection::Connection;
use crate::hub::LiveHub;
use crate::memory::MemoryRelay;
use crate::test_support::{
    PROJECT, USER, Warnings, join, open, poll_receive, presence, presence_hub, wire_message,
};

#[tokio::test(start_paused = true)]
async fn a_snapshot_keeps_location_view_and_selection_but_omits_the_cursor_and_self() {
    let hub = presence_hub(1, Arc::new(MemoryRelay::default()), 32);
    let mut first = hub.register(PROJECT, USER, "First".into()).unwrap();
    assert_eq!(presence(&mut first).await, Vec::<Participant>::new());
    let mut second = hub.register(PROJECT, USER, "Second".into()).unwrap();
    let first_entry = presence(&mut second).await.into_iter().next().unwrap();
    let second_entry = join(&mut first).await;
    assert_eq!(first_entry.connection.get_version(), Some(Version::Random));
    assert_eq!(second_entry.connection.get_version(), Some(Version::Random));
    assert_ne!(first_entry.connection, second_entry.connection);
    assert_eq!(first_entry.user, USER);
    assert_eq!(second_entry.user, USER);
    assert_eq!(first_entry.kind, ParticipantKind::Person);
    assert_eq!(first_entry.name, "First");

    let location = json!({
        "publication": Uuid::from_u128(1), "branch": "main", "pullRequest": null,
        "screenPath": "account/home", "viewport": "both", "colorScheme": "dark"
    });
    let pointer = cursor(31);
    let view = view(2);
    let selection = json!({"frame": frame(), "key": "a".repeat(64)});
    for (kind, value) in [
        ("location", &location),
        ("cursor", &pointer),
        ("view", &view),
        ("selection", &selection),
    ] {
        let mut extended = value.clone();
        extended["ignored"] = json!("ignore a field inside the event");
        let event = json!({"type": kind, kind: extended, "connection": second_entry.connection, "email": "ignored"});
        first.submit_text(&event.to_string()).unwrap();
    }
    advance(Duration::from_millis(50)).await;
    for (kind, value) in [
        ("location", &location),
        ("cursor", &pointer),
        ("view", &view),
        ("selection", &selection),
    ] {
        assert_eq!(
            wire_message(&mut second).await,
            json!({"type": kind, "connection": first_entry.connection, kind: value}),
        );
    }
    assert_eq!(poll_receive(&mut first).await, Poll::Pending);

    let mut newcomer = hub.register(PROJECT, USER, "Third".into()).unwrap();
    assert_eq!(
        wire_message(&mut newcomer).await,
        json!({"type": "presence", "participants": [
            {
                "connection": first_entry.connection, "user": USER, "kind": "person",
                "name": "First", "location": location, "view": view, "selection": selection
            },
            second_entry
        ]}),
    );
}

#[tokio::test(start_paused = true)]
async fn a_tick_keeps_the_last_cursor_and_view_for_each_sender() {
    let hub = presence_hub(1, Arc::new(MemoryRelay::default()), 32);
    let mut listener = open(&hub, PROJECT, USER).await;
    let mut first = open(&hub, PROJECT, USER).await;
    let first_id = join(&mut listener).await.connection;
    let mut second = open(&hub, PROJECT, USER).await;
    let second_id = join(&mut listener).await.connection;

    send(&mut first, "cursor", cursor(1));
    send(&mut first, "view", view(1));
    send(&mut first, "location", Value::Null);
    send(&mut first, "selection", json!({"frame": frame()}));
    send(&mut second, "cursor", cursor(3));
    send(&mut second, "view", view(3));
    send(&mut first, "view", view(2));
    send(&mut first, "selection", Value::Null);
    send(&mut first, "location", Value::Null);
    send(&mut first, "cursor", Value::Null);

    advance(Duration::from_millis(49)).await;
    assert_eq!(poll_receive(&mut listener).await, Poll::Pending);
    advance(Duration::from_millis(1)).await;
    for (connection, kind, value) in [
        (first_id, "location", Value::Null),
        (first_id, "selection", json!({"frame": frame()})),
        (second_id, "cursor", cursor(3)),
        (second_id, "view", view(3)),
        (first_id, "view", view(2)),
        (first_id, "selection", Value::Null),
        (first_id, "location", Value::Null),
        (first_id, "cursor", Value::Null),
    ] {
        assert_eq!(
            wire_message(&mut listener).await,
            json!({"type": kind, "connection": connection, kind: value}),
        );
    }
    assert_eq!(poll_receive(&mut listener).await, Poll::Pending);
}

#[tokio::test(start_paused = true)]
async fn invalid_presence_warns_once_and_a_client_frame_may_use_at_most_4096_bytes() {
    let hub = presence_hub(1, Arc::new(MemoryRelay::default()), 32);
    let mut listener = open(&hub, PROJECT, USER).await;
    let mut sender = open(&hub, PROJECT, USER).await;
    let connection = join(&mut listener).await.connection;
    let warnings = Warnings::default();
    let mut text = r#"{"type":"location","location":null}"#.to_owned();
    text.push_str(&" ".repeat(4_096 - text.len()));
    with_default(
        tracing_subscriber::registry().with(warnings.clone()),
        || {
            for bad in [
                r#"{"type":"location","location":{}}"#,
                r#"{"type":"view"}"#,
                r#"{"type":"selection","selection":false}"#,
            ] {
                sender.submit_text(bad).unwrap();
            }
            sender.submit_text(&text).unwrap();
            text.push(' ');
            assert!(matches!(
                sender.submit_text(&text),
                Err(Error::FrameTooLarge { bytes: 4_097 })
            ));
        },
    );
    advance(Duration::from_millis(50)).await;

    assert_eq!(warnings.count(), 1);
    assert_eq!(
        wire_message(&mut listener).await,
        json!({"type": "location", "location": null, "connection": connection}),
    );
    assert_eq!(poll_receive(&mut listener).await, Poll::Pending);
}

#[tokio::test(start_paused = true)]
async fn a_presence_snapshot_can_exceed_the_client_frame_limit() {
    let hub = presence_hub(1, Arc::new(MemoryRelay::default()), 32);
    let _participants = (0..30)
        .map(|_| hub.register(PROJECT, USER, "Reader".repeat(12)).unwrap())
        .collect::<Vec<_>>();
    let mut newcomer = hub.register(PROJECT, USER, "Third".into()).unwrap();
    let snapshot = wire_message(&mut newcomer).await;
    assert_eq!(snapshot["type"], "presence");
    assert_eq!(snapshot["participants"].as_array().unwrap().len(), 30);
    assert!(snapshot.to_string().len() > 4_096);
}

fn send(socket: &mut Connection, kind: &str, value: Value) {
    socket
        .submit_text(&json!({"type": kind, kind: value}).to_string())
        .unwrap();
}

fn frame() -> Value {
    json!({
        "publication": Uuid::from_u128(1),
        "screenPath": "account/home",
        "viewport": "mobile",
        "stepIndex": 2,
        "colorScheme": "dark"
    })
}

fn cursor(x: u32) -> Value {
    json!({"frame": frame(), "x": f64::from(x), "y": 21.0, "dx": -7.0, "dy": 0.0})
}

fn view(zoom: u8) -> Value {
    json!({"frame": frame(), "zoom": f64::from(zoom), "x": 16.0, "y": 29.0})
}
