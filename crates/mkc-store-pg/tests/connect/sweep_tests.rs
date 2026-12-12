//! Sweep online links at the heartbeat cutoff and end lost sandbox links.

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::Text;
use mkc_db::schema::connect::{connect_links, connect_replicas};
use mkc_store_interface::connect_socket::LinkCheck;
use uuid::Uuid;

use crate::fixture::{
    FIRST_LINK, REPLICA, SANDBOX, SECOND_LINK, address, database, end, end_sandbox, link, now,
    read, sandbox, time, write,
};

#[test]
fn replica_sweeps_at_the_heartbeat_boundary_and_ends_only_ended_sandboxes() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let old = time("2026-12-04T12:00:30Z");
    let fresh = time("2026-12-04T12:00:31Z");
    let sweep_at = time("2026-12-04T12:02:00Z");
    let other_replica = Uuid::from_u128(7);
    let other_sandbox = Uuid::from_u128(8);
    let dead_replica = Uuid::from_u128(10);
    let mut stale = link(Uuid::from_u128(9), now());
    stale.sandbox_id = other_sandbox;
    sandbox(store, other_sandbox, "topic/other");

    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    write(store, |q| q.insert_connect_link(&stale));
    assert_eq!(
        write(store, |q| q.claim_connect_socket(
            FIRST_LINK,
            other_replica,
            address(),
            old
        )),
        Some(old)
    );
    assert_eq!(
        write(store, |q| q.claim_connect_socket(
            stale.id,
            REPLICA,
            address(),
            old
        )),
        Some(old)
    );
    assert!(write(store, |q| q.replace_connect_link(SANDBOX, fresh)));
    write(store, |q| q.insert_connect_link(&link(SECOND_LINK, fresh)));
    end(&mut connection, SECOND_LINK, fresh);
    end_sandbox(store, SANDBOX, fresh);

    write(store, |q| {
        q.heartbeat_connect_replica(other_replica, address(), fresh)
    });
    write(store, |q| {
        q.heartbeat_connect_replica(other_replica, address(), old)
    });
    write(store, |q| {
        q.heartbeat_connect_replica(dead_replica, address(), old)
    });
    assert_eq!(
        connect_replicas::table
            .find(other_replica)
            .select(connect_replicas::heartbeat_at)
            .first::<DateTime<Utc>>(&mut connection)
            .unwrap(),
        fresh
    );
    let replica_lock = row_lock(&mut connection, REPLICA);
    assert_eq!(
        write(store, |q| q.sweep_stale_connect_links(old, sweep_at)),
        vec![stale.id]
    );
    assert_eq!(
        row_lock(&mut connection, dead_replica),
        "0",
        "a stale replica row that no online link names stays unlocked"
    );
    assert_ne!(
        row_lock(&mut connection, REPLICA),
        replica_lock,
        "the sweep locks the stale replica row of an online link"
    );
    assert_eq!(
        read(store, |q| q.check_connect_link(stale.id)),
        Some(LinkCheck {
            replica_id: None,
            online_changed_at: sweep_at,
            replaced: false,
            ended: false,
        })
    );
    assert_eq!(
        write(store, |q| q.end_sandbox_connect_links(sweep_at)),
        vec![FIRST_LINK]
    );
    let status = connect_links::table
        .find(FIRST_LINK)
        .select((
            connect_links::online,
            connect_links::replica_id,
            connect_links::ended_at,
        ))
        .first::<(bool, Option<Uuid>, Option<DateTime<Utc>>)>(&mut connection)
        .unwrap();
    assert_eq!(status, (true, Some(other_replica), Some(sweep_at)));
    assert_eq!(
        read(store, |q| q.connect_link_state(other_sandbox))
            .unwrap()
            .ended_at,
        None
    );
    assert_eq!(
        read(store, |q| q.connect_link_state(SANDBOX))
            .unwrap()
            .ended_at,
        Some(fresh)
    );
    assert_eq!(
        write(store, |q| q.end_sandbox_connect_links(sweep_at)),
        Vec::<Uuid>::new()
    );
}

/// Read `xmax` of a replica row: "0" until a transaction locks, updates or deletes
/// it, and then the ID of the last such transaction.
fn row_lock(connection: &mut PgConnection, replica: Uuid) -> String {
    connect_replicas::table
        .find(replica)
        .select(sql::<Text>("xmax::text"))
        .first(connection)
        .unwrap()
}
