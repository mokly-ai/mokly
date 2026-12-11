//! Two replica hubs and listener recovery on an isolated Postgres schema.

#![allow(clippy::unwrap_used, clippy::panic)]

use std::collections::BTreeMap;
use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live::hub::ReplicaHub;
use mkc_live_interface::error::Error;
use mkc_live_interface::messages::{
    Notice, PeerEvent, PresenceSignal, ServerMessage, ServerSignal,
};
use mkc_live_interface::relay::{
    InboundEvent, LiveRelay, ProjectBatch, ProjectNotice, RelayMessage, ReplicaId, TickBatch,
};
use mkc_test_pg::scratch_schema::ScratchSchema;
use serde_json::json;
use tokio::time::advance;
use uuid::Uuid;

#[path = "postgres/build_notices.rs"]
mod build_notices;
#[path = "postgres/clock.rs"]
mod clock;
#[path = "postgres/connect_link_notices.rs"]
mod connect_link_notices;
#[path = "postgres/database.rs"]
mod database;
#[path = "postgres/departures.rs"]
mod departures;
#[path = "postgres/presence.rs"]
mod presence;
#[path = "postgres/support.rs"]
mod support;

use self::clock::hold_clock;
use self::database::Database;
use self::support::{TEST_KIND, events, hub, notice, open, ready_relay, receive, receive_project};

#[tokio::test(start_paused = true)]
async fn two_hubs_receive_committed_notices_and_every_split_event() {
    let Some(schema) = ScratchSchema::create("live_replicas") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let _clock = hold_clock().await;
    let mut database = Database::connect(schema.scoped_url()).await;
    let (first, _) = hub(schema.scoped_url()).await;
    let (second, mut incoming) = hub(schema.scoped_url()).await;
    let project = ProjectId(Uuid::now_v7());
    let user = Uuid::now_v7().into();
    let mut source = open(&first, project, user).await;
    advance(Duration::from_millis(50)).await;
    assert!(matches!(
        receive_project(&mut incoming, project).await,
        InboundEvent::Relay(RelayMessage {
            updates: ProjectBatch { sync: true, .. },
            ..
        })
    ));
    let mut remote = open(&second, project, user).await;
    advance(Duration::from_millis(50)).await;
    assert!(matches!(
        receive(&mut source).await,
        ServerMessage::Presence(PresenceSignal::Join { .. })
    ));
    assert!(matches!(
        receive(&mut remote).await,
        ServerMessage::Presence(PresenceSignal::Join { .. })
    ));
    let id = Uuid::now_v7();

    let transaction = database.client.transaction().await.unwrap();
    notice(&transaction, project, id, 10).await;
    transaction.rollback().await.unwrap();
    let transaction = database.client.transaction().await.unwrap();
    notice(&transaction, project, id, 11).await;
    transaction.commit().await.unwrap();
    let expected = ServerMessage::Signal(ServerSignal::Notice(Notice {
        kind: "build".into(),
        id,
        sequence: 11,
    }));
    assert_eq!(receive(&mut source).await, expected);
    assert_eq!(receive(&mut remote).await, expected);

    let repeated = json!({"type": TEST_KIND, "value": "é".repeat(1_990)});
    let last = json!({"type": TEST_KIND, "value": "b".repeat(4_064)});
    assert_eq!(last.to_string().len(), 4_096);
    for value in [&repeated, &repeated, &last] {
        source.submit_text(&value.to_string()).unwrap();
    }
    advance(Duration::from_millis(50)).await;
    for value in [&repeated, &repeated, &last] {
        assert_eq!(
            serde_json::to_value(receive(&mut remote).await).unwrap(),
            *value
        );
    }
}

#[tokio::test(start_paused = true)]
async fn a_listener_reconnect_reports_a_gap_and_restores_both_subscriptions() {
    let Some(schema) = ScratchSchema::create("live_reconnect") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let mut database = Database::connect(schema.scoped_url()).await;
    let application = schema.name();
    let scoped = format!("{}&application_name={application}", schema.scoped_url());
    let relay = ready_relay(&scoped).await;
    let mut inbound = relay.subscribe();
    let row = database.client.query_one(
        "SELECT pid FROM pg_stat_activity WHERE application_name = $1 AND query LIKE 'LISTEN %'",
        &[&application],
    ).await.unwrap();
    let listener: i32 = row.get("pid");
    let terminated: bool = database
        .client
        .query_one("SELECT pg_terminate_backend($1)", &[&listener])
        .await
        .unwrap()
        .get(0);
    assert!(terminated);

    let project = ProjectId(Uuid::now_v7());
    assert_eq!(
        receive_project(&mut inbound, project).await,
        InboundEvent::Gap
    );
    let id = Uuid::now_v7();
    let transaction = database.client.transaction().await.unwrap();
    notice(&transaction, project, id, 12).await;
    transaction.commit().await.unwrap();
    assert_eq!(
        receive_project(&mut inbound, project).await,
        InboundEvent::Notice(ProjectNotice {
            project,
            notice: Notice {
                kind: "build".into(),
                id,
                sequence: 12
            },
        }),
    );

    let replica = ReplicaId(Uuid::now_v7());
    let event: PeerEvent = serde_json::from_value(json!({"type": TEST_KIND, "value": 15})).unwrap();
    relay
        .publish(TickBatch {
            replica,
            projects: BTreeMap::from([(project, events(vec![event.clone()]))]),
        })
        .unwrap();
    assert_eq!(
        receive_project(&mut inbound, project).await,
        InboundEvent::Relay(RelayMessage {
            replica,
            project,
            updates: events(vec![event]),
            gap: false,
        }),
    );
}

#[tokio::test(start_paused = true)]
async fn a_full_relay_queue_marks_the_dropped_project_for_resync() {
    let Some(schema) = ScratchSchema::create("live_relay_gap") else {
        return;
    };
    let _clock = hold_clock().await;
    let relay = Arc::new(ready_relay(schema.scoped_url()).await);
    let mut incoming = relay.subscribe();
    let remote = ReplicaHub::start(
        ReplicaId(Uuid::now_v7()),
        relay.clone(),
        &[],
        NonZeroUsize::new(8).unwrap(),
    )
    .unwrap();
    let project = ProjectId(Uuid::now_v7());
    let other_project = ProjectId(Uuid::now_v7());
    let user = Uuid::now_v7().into();
    let mut first = open(&remote, project, user).await;
    let mut second = open(&remote, project, user).await;
    let mut other = open(&remote, other_project, user).await;
    assert!(matches!(
        receive(&mut first).await,
        ServerMessage::Presence(PresenceSignal::Join { .. })
    ));

    let replica = ReplicaId(Uuid::now_v7());
    let event: PeerEvent = serde_json::from_value(json!({"type": TEST_KIND, "value": 15})).unwrap();
    let dropped = serde_json::from_value(json!({"type": TEST_KIND, "value": 16})).unwrap();
    relay
        .publish(TickBatch {
            replica,
            projects: BTreeMap::from([
                (project, events(vec![event.clone()])),
                (other_project, events(vec![event.clone()])),
            ]),
        })
        .unwrap();
    let result = relay.publish(TickBatch {
        replica,
        projects: BTreeMap::from([(project, events(vec![dropped]))]),
    });
    assert!(
        matches!(result, Err(Error::Internal(_))),
        "the pending tick fills the queue: {result:?}"
    );

    assert_eq!(
        receive_project(&mut incoming, project).await,
        InboundEvent::Relay(RelayMessage {
            replica,
            project,
            updates: events(vec![]),
            gap: true,
        }),
    );
    let resync = ServerMessage::Signal(ServerSignal::Resync);
    assert_eq!(receive(&mut first).await, resync);
    assert_eq!(receive(&mut second).await, resync);
    assert!(matches!(
        receive(&mut first).await,
        ServerMessage::Presence(PresenceSignal::Presence { .. })
    ));
    assert!(matches!(
        receive(&mut second).await,
        ServerMessage::Presence(PresenceSignal::Presence { .. })
    ));
    let delivered = ServerMessage::ClientEvent(event.clone());
    assert_eq!(receive(&mut first).await, delivered);
    assert_eq!(receive(&mut second).await, delivered);
    assert_eq!(receive(&mut other).await, delivered);

    relay
        .publish(TickBatch {
            replica,
            projects: BTreeMap::from([(project, events(vec![event]))]),
        })
        .unwrap();
    assert_eq!(receive(&mut first).await, delivered);
}
