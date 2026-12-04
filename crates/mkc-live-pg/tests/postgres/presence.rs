//! Presence shared by two replicas through the real Postgres relay.

use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use mkc_domain::ids::ProjectId;
use mkc_live::connection::PRESENCE_EVENT_KINDS;
use mkc_live::hub::ReplicaHub;
use mkc_live_interface::messages::{PeerEvent, PresenceSignal, ServerMessage};
use mkc_live_interface::presence::{ParticipantKind, PresenceEvent, PresenceUpdate};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, ReplicaId};
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::time::{Instant, advance, timeout};
use uuid::Uuid;

use super::clock::hold_clock;
use super::{open, ready_relay, receive, receive_project};

#[tokio::test(start_paused = true)]
async fn postgres_sync_recovers_kept_presence_and_a_lost_replica_expires() {
    let Some(schema) = ScratchSchema::create("live_presence") else {
        return;
    };
    let survivor_relay = Arc::new(ready_relay(schema.scoped_url()).await);
    let mut notifications = survivor_relay.subscribe();
    let survivor = start(survivor_relay);
    let project = ProjectId(Uuid::now_v7());
    let user = Uuid::now_v7().into();

    let (mut reader, participant, heartbeat_at) = {
        let _clock = hold_clock().await;
        let source_relay = Arc::new(ready_relay(schema.scoped_url()).await);
        let source = start(source_relay);
        let mut leader = open(&source, project, user).await;
        leader
            .submit_text(r#"{"type":"location","location":{"publication":"00000000-0000-0000-0000-000000000001","branch":"main","pullRequest":null,"screenPath":null,"viewport":"both","colorScheme":"dark"}}"#)
            .unwrap();
        advance(Duration::from_millis(50)).await;
        let InboundEvent::Relay(announcement) = receive_project(&mut notifications, project).await
        else {
            panic!("the first replica did not advertise its connection");
        };
        assert!(announcement.updates.sync);
        assert_eq!(announcement.updates.present.len(), 1);
        let connection = announcement.updates.present[0].connection;

        let mut reader = open(&survivor, project, user).await;
        advance(Duration::from_millis(50)).await;
        let ServerMessage::Presence(PresenceSignal::Join { participant }) =
            receive(&mut reader).await
        else {
            panic!("the first replica did not answer the second replica's sync request");
        };
        let heartbeat_at = Instant::now();
        assert_eq!(participant.connection, connection);
        assert_eq!(participant.kind, ParticipantKind::Person);
        assert_eq!(participant.user, user);
        assert_eq!(participant.name, "Reader");
        assert_eq!(
            participant
                .location
                .as_ref()
                .map(|location| location.branch.as_str()),
            Some("main")
        );

        leader
            .submit_text(r#"{"type":"selection","selection":null}"#)
            .unwrap();
        advance(Duration::from_millis(50)).await;
        assert_eq!(
            receive(&mut reader).await,
            ServerMessage::ClientEvent(PeerEvent::Presence(PresenceUpdate {
                connection,
                event: PresenceEvent::Selection { selection: None },
            })),
        );
        (reader, participant, heartbeat_at)
    };

    let expires = heartbeat_at + Duration::from_secs(30);
    advance(expires - Instant::now() - Duration::from_millis(2)).await;
    assert!(
        timeout(Duration::from_millis(1), reader.recv())
            .await
            .is_err()
    );
    advance(expires.saturating_duration_since(Instant::now())).await;
    assert_eq!(
        timeout(Duration::from_millis(1), receive(&mut reader))
            .await
            .unwrap(),
        ServerMessage::Presence(PresenceSignal::Leave {
            connection: participant.connection
        }),
    );
}

fn start(relay: Arc<dyn LiveRelay>) -> ReplicaHub {
    ReplicaHub::start(
        ReplicaId(Uuid::now_v7()),
        relay,
        PRESENCE_EVENT_KINDS,
        NonZeroUsize::new(32).unwrap(),
    )
    .unwrap()
}
