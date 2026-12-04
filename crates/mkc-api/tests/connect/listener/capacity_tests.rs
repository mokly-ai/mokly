//! Capacity replies over the test-only upgrade route.

use mokly_link::machine::DialError;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use tokio::sync::mpsc;
use tracing::{Event, Subscriber};
use tracing_subscriber::layer::{Context, SubscriberExt};
use tracing_subscriber::{Layer, Registry};
use uuid::Uuid;

use crate::fixture::Harness;

use super::fixture::{REPLICA, Server, board, guarded, wait_link};

const FIRST_SANDBOX: Uuid = Uuid::from_u128(71);
const SECOND_SANDBOX: Uuid = Uuid::from_u128(72);

#[tokio::test]
async fn full_replica_refuses_an_upgrade_then_accepts_it_after_socket_release() {
    let database = Harness::new().unwrap();
    let (released, mut releases) = mpsc::unbounded_channel();
    let subscriber = Registry::default().with(SocketEnds(released));
    let _subscription = tracing::subscriber::set_default(subscriber);
    let server = Server::start_with_capacity(&database, REPLICA, None, 1).await;
    let first = server.exchange(&database, FIRST_SANDBOX, 73);
    let second = server.exchange(&database, SECOND_SANDBOX, 74);
    let peer = server.connect(&first, board("topic/first")).await;
    wait_link(
        &database,
        FIRST_SANDBOX,
        "first link holds a slot and sent status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/first"),
    )
    .await;
    assert_eq!(
        server.dial(&second).await.err(),
        Some(DialError::Unavailable {
            status: Some(503),
            retry_after: None
        }),
    );

    peer.closer.close();
    assert_eq!(
        guarded(peer.task).await.unwrap(),
        LinkEnd::Closed(Close {
            code: CloseCode::NORMAL,
            reason: String::new()
        }),
    );
    assert_eq!(guarded(releases.recv()).await, Some(()));

    let peer = server.connect(&second, board("topic/second")).await;
    wait_link(
        &database,
        SECOND_SANDBOX,
        "second link now holds the slot and sent status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/second"),
    )
    .await;
    guarded(server.listener.shut_down()).await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "shutdown of the second link")
        .await;
}

struct SocketEnds(mpsc::UnboundedSender<()>);

impl<S: Subscriber> Layer<S> for SocketEnds {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        if event.metadata().name() == "connect link ended" {
            let _ = self.0.send(());
        }
    }
}
