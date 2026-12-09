//! Claim-checked release and the last status values of a socket.

use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mkc_store_interface::connect_socket::{FinalSocketStatus, SocketClaim};

use crate::fixture::{
    FIRST_LINK, REPLICA, SANDBOX, address, database, link, now, read, time, write,
};

#[test]
fn release_with_final_status_requires_the_current_claim() {
    let (store, _schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    write(store, |queries| {
        queries.insert_connect_link(&link(FIRST_LINK, now()))
    });
    let first = time("2026-12-04T12:00:10Z");
    assert_eq!(
        write(store, |queries| queries.claim_connect_socket(
            FIRST_LINK,
            REPLICA,
            address(),
            first
        )),
        Some(first),
    );
    let since = time("2026-12-04T12:00:30Z");
    assert_eq!(
        write(store, |queries| queries.claim_connect_socket(
            FIRST_LINK,
            REPLICA,
            address(),
            since
        )),
        Some(since),
    );
    let current = SocketClaim {
        link_id: FIRST_LINK,
        replica_id: REPLICA,
        since,
    };
    let ready = ServeState::Ready {
        source: ServeSource::Checkout,
        version: "1.2.3".into(),
    };
    assert!(write(store, |queries| queries
        .record_connect_serve(current, &ready)));
    let connected = read(store, |queries| queries.connect_link_state(SANDBOX)).unwrap();
    assert_eq!(
        (
            connected.online,
            connected.replica_id,
            connected.serve.as_ref(),
            connected.checkout_branch.as_deref()
        ),
        (true, Some(REPLICA), Some(&ready), Some("topic/work")),
    );
    let offline = time("2026-12-04T12:00:40Z");
    let status = FinalSocketStatus {
        serve: Some(ServeState::Stopped {
            retry_in_seconds: 8,
        }),
        branch: Some(None),
    };
    for (reason, claim) in [
        (
            "older claim",
            SocketClaim {
                since: first,
                ..current
            },
        ),
        (
            "other replica",
            SocketClaim {
                replica_id: SANDBOX,
                ..current
            },
        ),
    ] {
        assert!(
            !write(store, |queries| queries
                .release_connect_socket(claim, offline, &status)),
            "{reason}"
        );
        assert_eq!(
            read(store, |queries| queries.connect_link_state(SANDBOX)),
            Some(connected.clone()),
            "{reason}",
        );
    }
    assert!(write(store, |queries| queries
        .release_connect_socket(current, offline, &status)));
    let mut expected = connected;
    expected.online = false;
    expected.replica_id = None;
    expected.online_changed_at = offline;
    expected.serve = Some(ServeState::Stopped {
        retry_in_seconds: 8,
    });
    expected.checkout_branch = None;
    assert_eq!(
        read(store, |queries| queries.connect_link_state(SANDBOX)),
        Some(expected),
        "release must save the final serve and branch values with the offline state",
    );
}
