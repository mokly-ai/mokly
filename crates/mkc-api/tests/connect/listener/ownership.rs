//! A new claim owns the row across socket changes, loss and shutdown.

use mokly_link::machine::DialError;
use mokly_link::socket::CloseCode;
use uuid::Uuid;

use crate::fixture::Harness;
use crate::machine_fixture::{board, guarded, wait_link};

use super::fixture::{OTHER_REPLICA, REPLICA, Server};

const SANDBOX: Uuid = Uuid::from_u128(41);

pub(super) async fn check_ownership(database: &Harness) {
    let first = Server::start(database, REPLICA, None).await;
    let grant = first.exchange(database, SANDBOX, 40);
    let original = first.connect(&grant, board("topic/original")).await;
    let initial = wait_link(
        database,
        SANDBOX,
        "first socket online with status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/original"),
    )
    .await;

    let local = first.connect(&grant, board("topic/local")).await;
    original
        .expect_peer_close(CloseCode::GOING_AWAY, "", "replacement on the same replica")
        .await;
    let local_claim = wait_link(database, SANDBOX, "new local socket claim", |row| {
        row.online
            && row.online_changed_at != initial.online_changed_at
            && row.checkout_branch.as_deref() == Some("topic/local")
    })
    .await;
    assert_eq!(local_claim.replica_id, Some(REPLICA));

    let second = Server::start(database, OTHER_REPLICA, None).await;
    let remote = second.connect(&grant, board("topic/remote")).await;
    local
        .expect_peer_close(CloseCode::GOING_AWAY, "", "replacement on another replica")
        .await;
    guarded(first.listener.shut_down()).await;
    let moved = wait_link(database, SANDBOX, "status from the second replica", |row| {
        row.checkout_branch.as_deref() == Some("topic/remote")
    })
    .await;
    assert_eq!(
        (moved.online, moved.replica_id),
        (true, Some(OTHER_REPLICA))
    );

    remote.task.abort();
    assert!(guarded(remote.task).await.unwrap_err().is_cancelled());
    let offline = wait_link(database, SANDBOX, "offline after transport loss", |row| {
        !row.online
    })
    .await;
    assert_eq!((offline.replica_id, offline.goodbye_at), (None, None));

    let last = second.connect(&grant, board("topic/reconnected")).await;
    wait_link(
        database,
        SANDBOX,
        "online with status before shutdown",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/reconnected"),
    )
    .await;
    guarded(second.listener.shut_down()).await;
    last.expect_peer_close(CloseCode::GOING_AWAY, "", "shutdown of an open link")
        .await;
    let stopped = database.current_link(SANDBOX).unwrap();
    assert_eq!(
        (stopped.link_id, stopped.online, stopped.replica_id),
        (Uuid::from_u128(40), false, None)
    );

    assert_eq!(
        second.dial(&grant).await.err(),
        Some(DialError::Unavailable {
            status: Some(503),
            retry_after: None,
        }),
        "upgrade after shutdown",
    );
    assert_eq!(database.current_link(SANDBOX), Some(stopped));
}
