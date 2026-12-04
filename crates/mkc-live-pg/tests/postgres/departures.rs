//! Departure delivery while the Postgres relay has a queued publication.

use std::collections::BTreeMap;
use std::future::poll_fn;
use std::task::Poll;

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::Error;
use mkc_live_interface::presence::{Participant, ParticipantKind};
use mkc_live_interface::relay::{
    InboundEvent, LiveRelay, ProjectBatch, RelayMessage, ReplicaId, TickBatch,
};
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

use super::support::{ready_relay, receive_project};

#[tokio::test]
async fn a_full_queue_preserves_a_departure_after_its_queued_heartbeat() {
    let Some(schema) = ScratchSchema::create("live_pending_leave") else {
        return;
    };
    let relay = ready_relay(schema.scoped_url()).await;
    let (replica, project, participant) = fixture();
    let mut incoming = relay.subscribe();
    let (heartbeat, departure) = updates(participant);

    relay
        .publish(batch(replica, project, heartbeat.clone()))
        .unwrap();
    let publication = relay.publish(batch(replica, project, departure.clone()));
    assert!(
        publication.is_ok(),
        "departure was dropped: {publication:?}"
    );

    for updates in [heartbeat, departure] {
        assert_eq!(
            receive_project(&mut incoming, project).await,
            InboundEvent::Relay(RelayMessage {
                replica,
                project,
                updates,
                gap: false
            }),
        );
    }
}

#[tokio::test]
async fn relay_shutdown_waits_for_earlier_publications_and_commits_final_departures() {
    let Some(schema) = ScratchSchema::create("live_stop_leave") else {
        return;
    };
    let relay = ready_relay(schema.scoped_url()).await;
    let (replica, project, participant) = fixture();
    let mut incoming = relay.subscribe();
    let (mut heartbeat, final_departure) = updates(participant);
    let closed_earlier = Uuid::now_v7();
    heartbeat.present.push(Participant {
        connection: closed_earlier,
        ..heartbeat.present[0].clone()
    });
    let departure = ProjectBatch {
        left: vec![closed_earlier],
        ..ProjectBatch::default()
    };

    relay
        .publish(batch(replica, project, heartbeat.clone()))
        .unwrap();
    relay
        .publish(batch(replica, project, departure.clone()))
        .unwrap();
    let mut stopped = relay.shutdown(batch(replica, project, final_departure.clone()));
    assert!(poll_fn(|cx| Poll::Ready(stopped.as_mut().poll(cx).is_pending())).await);
    stopped.await.unwrap();

    for updates in [heartbeat.clone(), departure, final_departure] {
        assert_eq!(
            receive_project(&mut incoming, project).await,
            InboundEvent::Relay(RelayMessage {
                replica,
                project,
                updates,
                gap: false
            }),
        );
    }
    assert!(matches!(
        relay.publish(batch(replica, project, heartbeat)),
        Err(Error::Internal(_))
    ));
}

fn fixture() -> (ReplicaId, ProjectId, Participant) {
    let replica = ReplicaId(Uuid::now_v7());
    let project = ProjectId(Uuid::now_v7());
    let participant = Participant {
        connection: Uuid::now_v7(),
        user: Uuid::now_v7().into(),
        kind: ParticipantKind::Person,
        name: "Reader".into(),
        location: None,
        view: None,
        selection: None,
    };
    (replica, project, participant)
}

fn updates(participant: Participant) -> (ProjectBatch, ProjectBatch) {
    let departure = ProjectBatch {
        left: vec![participant.connection],
        ..ProjectBatch::default()
    };
    let heartbeat = ProjectBatch {
        present: vec![participant],
        ..ProjectBatch::default()
    };
    (heartbeat, departure)
}

fn batch(replica: ReplicaId, project: ProjectId, updates: ProjectBatch) -> TickBatch {
    TickBatch {
        replica,
        projects: BTreeMap::from([(project, updates)]),
    }
}
