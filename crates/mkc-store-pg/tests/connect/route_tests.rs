//! Replica addresses and the Postgres route of an online link.

use diesel::prelude::*;
use mkc_db::schema::connect::{connect_links, connect_replicas};
use mkc_store_interface::connect_socket::{FinalSocketStatus, LinkRoute, SocketClaim};
use uuid::Uuid;

use crate::fixture::{
    FIRST_LINK, REPLICA, SANDBOX, SECOND_LINK, address, database, end, link, now, read, time, write,
};

#[test]
fn claim_stores_the_address_for_new_and_legacy_replica_rows() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    let since = time("2026-12-04T12:01:00Z");
    let legacy = Uuid::from_u128(7);
    diesel::insert_into(connect_replicas::table)
        .values((
            connect_replicas::id.eq(legacy),
            connect_replicas::heartbeat_at.eq(now()),
        ))
        .execute(&mut connection)
        .unwrap();

    for (label, replica) in [("new replica", REPLICA), ("legacy replica", legacy)] {
        let claim = write(store, |q| {
            q.claim_connect_socket(FIRST_LINK, replica, address(), since)
        });
        assert!(claim.is_some(), "{label}");
        let stored = connect_replicas::table
            .find(replica)
            .select(connect_replicas::address)
            .first::<Option<String>>(&mut connection)
            .unwrap();
        assert_eq!(stored.as_deref(), Some("127.0.0.1:8090"), "{label}");
    }
}

#[test]
fn screen_route_returns_online_owner_and_keeps_legacy_address_optional() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let route = |id| read(store, |q| q.find_connect_screen_route(id));
    assert_eq!(route(FIRST_LINK), None, "unknown link");

    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    assert_eq!(route(FIRST_LINK), None, "offline link");
    let since = write(store, |q| {
        q.claim_connect_socket(FIRST_LINK, REPLICA, address(), now())
    })
    .unwrap();
    assert_eq!(
        route(FIRST_LINK),
        Some(LinkRoute {
            replica_id: REPLICA,
            address: Some("127.0.0.1:8090".parse().unwrap())
        }),
        "online link"
    );

    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    diesel::update(connect_replicas::table.find(REPLICA))
        .set(connect_replicas::address.eq(None::<String>))
        .execute(&mut connection)
        .unwrap();
    assert_eq!(
        route(FIRST_LINK),
        Some(LinkRoute {
            replica_id: REPLICA,
            address: None
        })
    );

    let claim = SocketClaim {
        link_id: FIRST_LINK,
        replica_id: REPLICA,
        since,
    };
    assert!(write(store, |q| q.release_connect_socket(
        claim,
        now(),
        &FinalSocketStatus::default()
    )));
    assert_eq!(route(FIRST_LINK), None, "released link");
}

#[test]
fn screen_route_excludes_replaced_and_ended_links_with_a_replica() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let route = |id| read(store, |q| q.find_connect_screen_route(id));
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    write(store, |q| {
        q.claim_connect_socket(FIRST_LINK, REPLICA, address(), now())
    });
    assert!(write(store, |q| q.replace_connect_link(SANDBOX, now())));
    let replaced = connect_links::table.find(FIRST_LINK);
    assert!(
        replaced
            .select(connect_links::online)
            .first::<bool>(&mut connection)
            .unwrap()
    );
    let replaced = route(FIRST_LINK);

    write(store, |q| q.insert_connect_link(&link(SECOND_LINK, now())));
    write(store, |q| {
        q.claim_connect_socket(SECOND_LINK, REPLICA, address(), now())
    });
    end(&mut connection, SECOND_LINK, now());
    assert_eq!(
        (replaced, route(SECOND_LINK), route(FIRST_LINK)),
        (None, None, None)
    );
}
