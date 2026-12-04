//! Sender retry behaviour observed through relay publication.

#![allow(clippy::unwrap_used)]

use std::collections::{BTreeMap, BTreeSet};
use std::future::ready;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::Error;
use mkc_live_interface::relay::{LiveRelay, ProjectBatch, ReplicaId, TickBatch};
use serde_json::json;
use tokio::sync::{broadcast, mpsc, watch};
use tokio::time::advance;
use uuid::Uuid;

use crate::pending_gaps::PendingGaps;
use crate::publications::PendingPublications;
use crate::sender::run_sender;

use super::{Failure, INBOUND_CAPACITY, PENDING_TICKS, PostgresRelay, Workers};

const REPLICA: ReplicaId = ReplicaId(Uuid::from_u128(1));
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(2));
const OTHER_PROJECT: ProjectId = ProjectId(Uuid::from_u128(3));

#[tokio::test(start_paused = true)]
async fn disconnected_sender_drains_ticks_and_backs_off_connection_attempts() {
    let attempts = Arc::new(AtomicUsize::new(0));
    let observed = attempts.clone();
    let (outbound, batches) = mpsc::channel(PENDING_TICKS);
    let gaps = Arc::new(PendingGaps::default());
    let sender_gaps = gaps.clone();
    let pending = Arc::new(PendingPublications::default());
    let sender_pending = pending.clone();
    let sender = tokio::spawn(async move {
        run_sender(batches, &sender_gaps, &sender_pending, &|| {
            observed.fetch_add(1, Ordering::Relaxed);
            Box::pin(ready(Err(Error::internal(Failure::SenderClosed))))
        })
        .await;
    });
    let relay = PostgresRelay {
        inbound: broadcast::Sender::new(INBOUND_CAPACITY),
        outbound,
        ready: watch::channel(false).1,
        gaps,
        pending,
        workers: Some(Workers {
            listener: tokio::spawn(ready(())),
            sender,
        }),
    };

    assert_eq!(publish_tick(&relay, &attempts, PROJECT).await, 1);
    for (index, delay_ms) in [500, 1_000, 2_000, 4_000, 8_000, 15_000, 15_000]
        .into_iter()
        .enumerate()
    {
        let before = index + 1;
        advance(Duration::from_millis(delay_ms - 1)).await;
        for _ in 0..3 {
            assert_eq!(
                publish_tick(&relay, &attempts, OTHER_PROJECT).await,
                before,
                "tick before the {delay_ms} ms retry deadline"
            );
        }
        advance(Duration::from_millis(1)).await;
        assert_eq!(
            publish_tick(&relay, &attempts, PROJECT).await,
            before + 1,
            "tick at the {delay_ms} ms retry deadline"
        );
    }
    advance(Duration::from_secs(20)).await;
    assert_eq!(publish_tick(&relay, &attempts, PROJECT).await, 9);
    assert_eq!(
        relay.gaps.take(),
        BTreeSet::from([(REPLICA, PROJECT), (REPLICA, OTHER_PROJECT)])
    );
}

async fn publish_tick(relay: &PostgresRelay, attempts: &AtomicUsize, project: ProjectId) -> usize {
    let event = serde_json::from_value(json!({"type": "test-event", "value": 1})).unwrap();
    relay
        .publish(TickBatch {
            replica: REPLICA,
            projects: BTreeMap::from([(
                project,
                ProjectBatch {
                    events: vec![event],
                    ..ProjectBatch::default()
                },
            )]),
        })
        .unwrap();
    // The current-thread worker takes the tick and completes its immediate
    // connector before the publisher wakes for the freed queue slot.
    let _slot = relay.outbound.reserve().await.unwrap();
    attempts.load(Ordering::Relaxed)
}
