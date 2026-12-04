//! Heartbeats store the address and recreate a removed replica.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::connect_replicas;

use crate::fixture::{REPLICA, address, database, time, write};

#[test]
fn heartbeat_recreates_a_deleted_replica_row() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let replica_row = |connection: &mut PgConnection| {
        connect_replicas::table
            .find(REPLICA)
            .select((connect_replicas::heartbeat_at, connect_replicas::address))
            .first::<(DateTime<Utc>, Option<String>)>(connection)
            .optional()
            .unwrap()
    };

    let first = time("2026-12-04T12:00:30Z");
    write(store.as_ref(), |queries| {
        queries.heartbeat_connect_replica(REPLICA, address(), first)
    });
    assert_eq!(
        replica_row(&mut connection),
        Some((first, Some("127.0.0.1:8090".into()))),
        "the first heartbeat stores the replica address"
    );

    diesel::update(connect_replicas::table.find(REPLICA))
        .set(connect_replicas::address.eq(None::<String>))
        .execute(&mut connection)
        .unwrap();
    write(store.as_ref(), |queries| {
        queries.heartbeat_connect_replica(REPLICA, address(), first)
    });
    assert_eq!(
        replica_row(&mut connection),
        Some((first, Some("127.0.0.1:8090".into()))),
        "the next heartbeat fills in a legacy replica address"
    );
    assert_eq!(
        diesel::delete(connect_replicas::table.find(REPLICA))
            .execute(&mut connection)
            .unwrap(),
        1
    );
    assert_eq!(replica_row(&mut connection), None);

    let second = time("2026-12-04T12:01:00Z");
    write(store.as_ref(), |queries| {
        queries.heartbeat_connect_replica(REPLICA, address(), second)
    });
    assert_eq!(
        replica_row(&mut connection),
        Some((second, Some("127.0.0.1:8090".into())))
    );
}
