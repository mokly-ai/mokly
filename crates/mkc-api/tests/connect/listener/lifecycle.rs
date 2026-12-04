//! Live checks close replaced, ended and deleted links with their wire reasons.

use mkc_store_interface::store::Callback;
use mokly_link::machine::DialError;
use mokly_link::socket::CloseCode;
use uuid::Uuid;

use crate::fixture::{Harness, PROJECT, time};

use super::fixture::{REPLICA, Server, board, guarded, wait_link};

const SANDBOX: Uuid = Uuid::from_u128(34);

const FIRST: Uuid = Uuid::from_u128(30);
const SECOND: Uuid = Uuid::from_u128(31);
const OTHER_SANDBOX: Uuid = Uuid::from_u128(32);

pub(super) async fn check_lifecycle(database: &Harness) {
    let server = Server::start(database, REPLICA, None).await;
    let old = server.exchange(database, SANDBOX, FIRST.as_u128());
    let peer = server.connect(&old, board("topic/first")).await;
    wait_link(
        database,
        SANDBOX,
        "first exchange online with status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/first"),
    )
    .await;

    let new = server.exchange(database, SANDBOX, SECOND.as_u128());
    peer.expect_peer_close(
        CloseCode::REPLACED,
        "replaced by a newer exchange",
        "exchange replaces an open link",
    )
    .await;
    server
        .connect(&old, board("topic/replaced"))
        .await
        .expect_peer_close(
            CloseCode::REPLACED,
            "replaced by a newer exchange",
            "upgrade with a replaced token",
        )
        .await;
    let peer = server.connect(&new, board("topic/second")).await;
    wait_link(
        database,
        SANDBOX,
        "second exchange online with status",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/second"),
    )
    .await;
    let rows = database.stored_links();
    let old_row = rows.iter().find(|row| row.id == FIRST).unwrap();
    assert_eq!(
        (old_row.id, old_row.online, old_row.replica_id),
        (FIRST, false, None)
    );
    assert_eq!(
        old_row.online_changed_at,
        time("2026-12-04T12:01:00.000001Z")
    );

    let ended = time("2026-12-04T12:05:00Z");
    database.set_link_end(SECOND, Some(ended));
    peer.expect_peer_close(
        CloseCode::ENDED,
        "sandbox ended",
        "sandbox ends with an open link",
    )
    .await;
    let offline = wait_link(database, SANDBOX, "offline after sandbox ended", |row| {
        !row.online
    })
    .await;
    assert_eq!((offline.replica_id, offline.ended_at), (None, Some(ended)));
    assert!(matches!(
        server.dial(&new).await,
        Err(DialError::TokenRejected)
    ));
    assert!(matches!(
        server.dial(&old).await,
        Err(DialError::TokenRejected)
    ));

    let deleted = server.exchange(database, OTHER_SANDBOX, 33);
    let peer = server.connect(&deleted, board("topic/delete")).await;
    wait_link(
        database,
        OTHER_SANDBOX,
        "online with status before project deletion",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/delete"),
    )
    .await;
    database
        .store()
        .transaction(&mut Callback(&mut |queries| {
            queries.delete_project(PROJECT)
        }))
        .unwrap();
    peer.expect_peer_close(CloseCode::ENDED, "project deleted", "project deletion")
        .await;
    assert_eq!(database.current_link(OTHER_SANDBOX), None);
    guarded(server.listener.shut_down()).await;
}
