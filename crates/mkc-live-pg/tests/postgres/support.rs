//! Test hubs, database notifications and socket readers for relay tests.

use std::num::NonZeroUsize;
use std::sync::Arc;

use mkc_domain::ids::{ProjectId, UserId};
use mkc_live::connection::{ClientEventKind, Connection};
use mkc_live::hub::{LiveHub, ReplicaHub};
use mkc_live::outbound::Outbound;
use mkc_live_interface::messages::{PeerEvent, PresenceSignal, ServerMessage};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ProjectBatch, ReplicaId};
use mkc_live_pg::relay::PostgresRelay;
use tokio::sync::broadcast;
use tokio_postgres::Transaction;
use uuid::Uuid;

pub(super) const TEST_KIND: &str = "test-event";

pub(super) async fn hub(url: &str) -> (ReplicaHub, broadcast::Receiver<InboundEvent>) {
    let relay = Arc::new(ready_relay(url).await);
    let incoming = relay.subscribe();
    let hub = ReplicaHub::start(
        ReplicaId(Uuid::now_v7()),
        relay,
        &[ClientEventKind {
            name: TEST_KIND,
            coalesce_key: None,
        }],
        NonZeroUsize::new(8).unwrap(),
    )
    .unwrap();
    (hub, incoming)
}

pub(super) async fn ready_relay(url: &str) -> PostgresRelay {
    let relay = PostgresRelay::start(url);
    relay.readiness().wait_for(|ready| *ready).await.unwrap();
    relay
}

pub(super) async fn notice(
    transaction: &Transaction<'_>,
    project: ProjectId,
    id: Uuid,
    sequence: i64,
) {
    transaction
        .execute(
            "SELECT mkc_live_notice($1, $2, $3, $4)",
            &[&project.0, &"build", &id, &sequence],
        )
        .await
        .unwrap();
}

pub(super) async fn receive(connection: &mut Connection) -> ServerMessage {
    let Some(Outbound::Message(message)) = connection.recv().await else {
        panic!("expected a message on a live socket");
    };
    message.as_ref().clone()
}

pub(super) async fn receive_project(
    inbound: &mut broadcast::Receiver<InboundEvent>,
    project: ProjectId,
) -> InboundEvent {
    loop {
        let event = inbound.recv().await.unwrap();
        match &event {
            InboundEvent::Notice(notice) if notice.project == project => return event,
            InboundEvent::Relay(relay) if relay.project == project => return event,
            InboundEvent::Gap => return event,
            _ => {}
        }
    }
}

pub(super) async fn open(hub: &ReplicaHub, project: ProjectId, user: UserId) -> Connection {
    let mut connection = hub.register(project, user, "Reader".into()).unwrap();
    assert!(matches!(
        receive(&mut connection).await,
        ServerMessage::Presence(PresenceSignal::Presence { .. })
    ));
    connection
}

pub(super) fn events(events: Vec<PeerEvent>) -> ProjectBatch {
    ProjectBatch {
        events,
        ..ProjectBatch::default()
    }
}
