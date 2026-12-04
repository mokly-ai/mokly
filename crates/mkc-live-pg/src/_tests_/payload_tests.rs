//! Relay message packing and JSON notification decoding.

#![allow(clippy::unwrap_used)]

use std::collections::{BTreeMap, BTreeSet};

use mkc_domain::ids::ProjectId;
use mkc_live_interface::messages::{Notice, PeerEvent};
use mkc_live_interface::presence::Participant;
use mkc_live_interface::relay::{
    InboundEvent, ProjectBatch, ProjectNotice, RelayMessage, ReplicaId, TickBatch,
};
use serde_json::json;
use uuid::Uuid;

use super::{decode, encode};

const REPLICA: ReplicaId = ReplicaId(Uuid::from_u128(1));
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(2));
const OTHER: ProjectId = ProjectId(Uuid::from_u128(3));

#[test]
fn a_tick_splits_by_project_and_byte_length_in_receive_order() {
    let first = event("é".repeat(1_990));
    let second = event("b".repeat(3_990));
    let third = event("final".into());
    let other = event("other project".into());
    let batch = TickBatch {
        replica: REPLICA,
        projects: BTreeMap::from([
            (
                PROJECT,
                events(vec![first.clone(), second.clone(), third.clone()]),
            ),
            (OTHER, events(vec![other.clone()])),
        ]),
    };

    let encoded = encode(batch).unwrap();
    assert_eq!(encoded.largest_dropped_update, None);
    let payloads = encoded.payloads;
    assert_eq!(payloads.len(), 3);
    assert!(payloads.iter().all(|payload| payload.len() < 7_900));
    let messages = payloads
        .iter()
        .map(|payload| serde_json::from_str::<RelayMessage>(payload).unwrap())
        .collect::<Vec<_>>();
    assert_eq!(
        messages,
        vec![
            RelayMessage {
                replica: REPLICA,
                project: PROJECT,
                updates: events(vec![first]),
                gap: false,
            },
            RelayMessage {
                replica: REPLICA,
                project: PROJECT,
                updates: events(vec![second, third]),
                gap: false,
            },
            RelayMessage {
                replica: REPLICA,
                project: OTHER,
                updates: events(vec![other]),
                gap: false,
            },
        ]
    );
}

#[test]
fn channel_payloads_decode_into_the_relay_contract() {
    let notice = r#"{
        "project":"00000000-0000-0000-0000-000000000002",
        "kind":"build",
        "id":"00000000-0000-0000-0000-000000000004",
        "sequence":14
    }"#;
    assert_eq!(
        decode("mkc_live_notice", notice).unwrap(),
        Some(InboundEvent::Notice(ProjectNotice {
            project: PROJECT,
            notice: Notice {
                kind: "build".into(),
                id: Uuid::from_u128(4),
                sequence: 14,
            },
        }))
    );
    let relay = r#"{
        "replica":"00000000-0000-0000-0000-000000000001",
        "project":"00000000-0000-0000-0000-000000000003",
        "events":[{"type":"test-event","value":"hello"}]
    }"#;
    assert_eq!(
        decode("mkc_live_relay", relay).unwrap(),
        Some(InboundEvent::Relay(RelayMessage {
            replica: REPLICA,
            project: OTHER,
            updates: events(vec![event("hello".into())]),
            gap: false,
        }))
    );
}

#[test]
fn oversized_events_leave_other_events_in_receive_order() {
    let first = event("first".into());
    let last = event("last".into());
    let other = event("other project".into());
    let oversized = event("a".repeat(7_900));
    // A relay envelope and a two-byte chunk suffix bring this to 7,900 bytes.
    let at_limit = event("b".repeat(7_755));
    let batch = TickBatch {
        replica: REPLICA,
        projects: BTreeMap::from([
            (
                PROJECT,
                events(vec![first.clone(), oversized, last.clone()]),
            ),
            (OTHER, events(vec![other.clone(), at_limit])),
        ]),
    };

    let encoded = encode(batch).unwrap();
    assert_eq!(encoded.largest_dropped_update, Some((PROJECT, 7_932)));
    assert_eq!(
        encoded.dropped_projects,
        BTreeSet::from([(REPLICA, PROJECT), (REPLICA, OTHER)])
    );
    let payloads = encoded.payloads;
    assert!(payloads.iter().all(|payload| payload.len() < 7_900));
    let messages = payloads
        .iter()
        .map(|payload| serde_json::from_str::<RelayMessage>(payload).unwrap())
        .collect::<Vec<_>>();
    assert_eq!(
        messages,
        vec![
            RelayMessage {
                replica: REPLICA,
                project: PROJECT,
                updates: events(vec![first, last]),
                gap: false,
            },
            RelayMessage {
                replica: REPLICA,
                project: OTHER,
                updates: events(vec![other]),
                gap: false,
            },
        ]
    );
}

#[test]
fn a_large_heartbeat_splits_before_events_leaves_and_sync() {
    let frame = json!({
        "publication": Uuid::from_u128(22),
        "screenPath": "a".repeat(256),
        "stepIndex": 1_000_000,
        "viewport": "desktop",
        "colorScheme": "light",
    });
    let present = (1..=12)
        .map(|index| {
            serde_json::from_value::<Participant>(json!({
                "connection": Uuid::from_u128(index),
                "user": Uuid::from_u128(21),
                "kind": "person",
                "name": "é".repeat(80),
                "location": {
                    "publication": Uuid::from_u128(22),
                    "branch": "\"".repeat(255),
                    "pullRequest": 12,
                    "screenPath": "b".repeat(256),
                    "viewport": "both",
                    "colorScheme": "light"
                },
                "view": {"frame": frame, "zoom": 0.08, "x": 1_000_000.0, "y": -1_000_000.0},
                "selection": {"frame": frame, "key": "f".repeat(64)}
            }))
            .unwrap()
        })
        .collect::<Vec<_>>();
    let events = vec![event("test".into())];
    let left = vec![Uuid::from_u128(13)];
    let encoded = encode(TickBatch {
        replica: REPLICA,
        projects: BTreeMap::from([(
            PROJECT,
            ProjectBatch {
                present: present.clone(),
                events: events.clone(),
                left: left.clone(),
                sync: true,
            },
        )]),
    })
    .unwrap();
    assert_eq!(encoded.largest_dropped_update, None);
    assert_eq!(encoded.dropped_projects, BTreeSet::new());
    assert!(encoded.payloads.len() > 1);
    assert!(encoded.payloads.iter().all(|payload| payload.len() < 7_900));
    let updates = encoded
        .payloads
        .iter()
        .map(|payload| {
            serde_json::from_str::<RelayMessage>(payload)
                .unwrap()
                .updates
        })
        .collect::<Vec<_>>();
    let (last, earlier) = updates.split_last().unwrap();
    for update in earlier {
        assert_eq!(update.events, Vec::<PeerEvent>::new());
        assert_eq!(update.left, Vec::<Uuid>::new());
        assert!(!update.sync);
    }
    assert_eq!(last.events, events);
    assert_eq!(last.left, left);
    assert!(last.sync);
    let received = updates
        .into_iter()
        .flat_map(|update| update.present)
        .collect::<Vec<_>>();
    assert_eq!(received, present);
}

fn event(value: String) -> PeerEvent {
    serde_json::from_value(json!({"type": "test-event", "value": value})).unwrap()
}

fn events(events: Vec<PeerEvent>) -> ProjectBatch {
    ProjectBatch {
        events,
        ..ProjectBatch::default()
    }
}
