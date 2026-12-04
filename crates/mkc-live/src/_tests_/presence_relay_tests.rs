//! Presence recovery and deadlines at the hub's relay boundary.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::time::Duration;

use mkc_live_interface::presence::{Participant, ParticipantKind};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ProjectBatch, RelayMessage};
use serde_json::json;
use tokio::time::{Instant, advance, timeout};
use uuid::Uuid;

use crate::memory::MemoryRelay;
use crate::test_support::{
    PROJECT, REMOTE_REPLICA, USER, join, notice, notice_message, open, presence, presence_hub,
    receive, relay_updates, remote_publish, resync_message, wire_message,
};

#[tokio::test(start_paused = true)]
async fn relay_loss_sends_resync_then_presence_and_requests_a_heartbeat() {
    let relay = Arc::new(MemoryRelay::default());
    let mut batches = relay.subscribe();
    let hub = presence_hub(1, relay.clone(), 32);
    let mut reader = open(&hub, PROJECT, USER).await;
    advance(Duration::from_millis(50)).await;
    assert!(relay_updates(&mut batches).await.sync);

    let participant = remote_participant();
    remote_publish(
        &relay,
        ProjectBatch {
            present: vec![participant.clone()],
            ..ProjectBatch::default()
        },
    );
    assert_eq!(join(&mut reader).await, participant);
    relay.inject_gap();
    assert_eq!(receive(&mut reader).await, resync_message());
    assert_eq!(presence(&mut reader).await, vec![participant]);
    advance(Duration::from_millis(50)).await;
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            sync: true,
            ..ProjectBatch::default()
        },
    );
}

#[tokio::test(start_paused = true)]
async fn a_lagged_relay_receiver_requests_sync_after_resync_and_presence() {
    let relay = Arc::new(MemoryRelay::default());
    let mut batches = relay.subscribe();
    let hub = presence_hub(1, relay.clone(), 300);
    let mut reader = open(&hub, PROJECT, USER).await;
    advance(Duration::from_millis(50)).await;
    assert!(relay_updates(&mut batches).await.sync);

    for sequence in 0..257 {
        relay.inject_notice(notice(PROJECT, sequence));
    }
    batches = relay.subscribe();
    assert_eq!(receive(&mut reader).await, resync_message());
    assert_eq!(presence(&mut reader).await, Vec::<Participant>::new());
    assert_eq!(receive(&mut reader).await, notice_message(1));
    advance(Duration::from_millis(50)).await;
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            sync: true,
            ..ProjectBatch::default()
        },
    );
}

#[tokio::test(start_paused = true)]
async fn a_relay_message_applies_the_gap_then_heartbeat_events_and_leaves() {
    let relay = Arc::new(MemoryRelay::default());
    let mut batches = relay.subscribe();
    let hub = presence_hub(1, relay.clone(), 32);
    let mut reader = open(&hub, PROJECT, USER).await;
    advance(Duration::from_millis(50)).await;
    let own = relay_updates(&mut batches).await.present;
    let participant = remote_participant();
    let connection = participant.connection;
    let event = json!({"type": "view", "connection": connection, "view": null});

    relay.send(InboundEvent::Relay(RelayMessage {
        replica: REMOTE_REPLICA,
        project: PROJECT,
        gap: true,
        updates: ProjectBatch {
            present: vec![participant.clone()],
            events: vec![serde_json::from_value(event.clone()).unwrap()],
            left: vec![connection],
            sync: true,
        },
    }));
    assert_eq!(receive(&mut reader).await, resync_message());
    assert_eq!(presence(&mut reader).await, Vec::<Participant>::new());
    assert_eq!(join(&mut reader).await, participant);
    assert_eq!(wire_message(&mut reader).await, event);
    assert_eq!(
        wire_message(&mut reader).await,
        json!({"type": "leave", "connection": connection})
    );
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            present: own,
            ..ProjectBatch::default()
        },
    );
    advance(Duration::from_millis(50)).await;
    assert_eq!(
        relay_updates(&mut batches).await,
        ProjectBatch {
            sync: true,
            ..ProjectBatch::default()
        },
    );
}

#[tokio::test(start_paused = true)]
async fn heartbeats_replace_state_and_only_heartbeats_extend_remote_expiry() {
    let relay = Arc::new(MemoryRelay::default());
    let hub = presence_hub(1, relay.clone(), 32);
    let mut reader = open(&hub, PROJECT, USER).await;
    let mut participant = remote_participant();
    remote_publish(
        &relay,
        ProjectBatch {
            present: vec![participant.clone()],
            ..ProjectBatch::default()
        },
    );
    assert_eq!(join(&mut reader).await, participant);

    advance(Duration::from_secs(10)).await;
    participant.location = serde_json::from_value(json!({
        "publication": Uuid::from_u128(1), "branch": "updated", "pullRequest": null,
        "screenPath": "account/home", "viewport": "mobile", "colorScheme":"dark"
    }))
    .unwrap();
    remote_publish(
        &relay,
        ProjectBatch {
            present: vec![participant.clone()],
            ..ProjectBatch::default()
        },
    );
    assert_eq!(join(&mut reader).await, participant);
    let expires = Instant::now() + Duration::from_secs(30);
    remote_publish(
        &relay,
        ProjectBatch {
            present: vec![participant.clone()],
            ..ProjectBatch::default()
        },
    );
    relay.inject_notice(notice(PROJECT, 17));
    assert_eq!(receive(&mut reader).await, notice_message(17));

    advance(Duration::from_secs(20)).await;
    let event = json!({"type": "cursor", "connection": participant.connection, "cursor": null});
    remote_publish(
        &relay,
        ProjectBatch {
            events: vec![serde_json::from_value(event.clone()).unwrap()],
            ..ProjectBatch::default()
        },
    );
    assert_eq!(wire_message(&mut reader).await, event);
    advance(expires - Instant::now() - Duration::from_millis(2)).await;
    assert!(
        timeout(Duration::from_millis(1), reader.recv())
            .await
            .is_err()
    );
    advance(expires.saturating_duration_since(Instant::now())).await;
    assert_eq!(
        wire_message(&mut reader).await,
        json!({"type": "leave", "connection": participant.connection}),
    );
}

fn remote_participant() -> Participant {
    Participant {
        connection: Uuid::from_u128(4),
        user: USER,
        kind: ParticipantKind::Person,
        name: "Remote reader".into(),
        location: None,
        view: None,
        selection: None,
    }
}
