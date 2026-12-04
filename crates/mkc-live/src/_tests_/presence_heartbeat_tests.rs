//! Heartbeat and sync publication on the replica's paused clock.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::time::Duration;

use mkc_live_interface::relay::{LiveRelay, ProjectBatch};
use serde_json::json;
use tokio::sync::broadcast;
use tokio::time::advance;
use uuid::Uuid;

use crate::memory::MemoryRelay;
use crate::test_support::{
    PROJECT, USER, join, open, presence_hub, relay_updates, remote_publish, wire_message,
};

#[tokio::test(start_paused = true)]
async fn the_first_socket_requests_sync_and_a_request_gets_an_immediate_heartbeat() {
    let relay = Arc::new(MemoryRelay::default());
    let mut batches = relay.subscribe();
    let hub = presence_hub(1, relay.clone(), 32);
    let mut first = open(&hub, PROJECT, USER).await;

    advance(Duration::from_millis(50)).await;
    let opening = relay_updates(&mut batches).await;
    assert!(opening.sync);
    assert_eq!(opening.present.len(), 1);
    assert_eq!(opening.present[0].user, USER);

    let departed = {
        let _second = open(&hub, PROJECT, USER).await;
        let second = join(&mut first).await;
        advance(Duration::from_millis(50)).await;
        assert_eq!(
            relay_updates(&mut batches).await,
            ProjectBatch {
                present: vec![second.clone()],
                ..ProjectBatch::default()
            }
        );
        remote_publish(
            &relay,
            ProjectBatch {
                sync: true,
                ..ProjectBatch::default()
            },
        );
        assert_eq!(
            relay_updates(&mut batches).await,
            ProjectBatch {
                present: vec![opening.present[0].clone(), second.clone()],
                ..ProjectBatch::default()
            }
        );
        second.connection
    };
    assert_eq!(
        wire_message(&mut first).await,
        json!({"type": "leave", "connection": departed}),
    );
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            left: vec![departed],
            ..ProjectBatch::default()
        }
    );
}

#[tokio::test(start_paused = true)]
async fn a_heartbeat_at_ten_seconds_carries_the_last_kept_state() {
    let relay = Arc::new(MemoryRelay::default());
    let mut batches = relay.subscribe();
    let hub = presence_hub(1, relay, 32);
    let mut reader = open(&hub, PROJECT, USER).await;
    advance(Duration::from_millis(50)).await;
    let mut expected = relay_updates(&mut batches).await.present.remove(0);
    let location = json!({
        "publication": Uuid::from_u128(1), "branch": "main", "pullRequest": 6,
        "screenPath": null, "viewport": "both", "colorScheme": "dark"
    });
    reader
        .submit_text(&json!({"type": "location", "location": location}).to_string())
        .unwrap();
    advance(Duration::from_millis(50)).await;
    assert_eq!(relay_updates(&mut batches).await.events.len(), 1);

    advance(Duration::from_millis(9_899)).await;
    assert_eq!(
        batches.try_recv(),
        Err(broadcast::error::TryRecvError::Empty)
    );
    advance(Duration::from_millis(1)).await;
    expected.location = serde_json::from_value(location).unwrap();
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            present: vec![expected],
            ..ProjectBatch::default()
        },
    );
}
