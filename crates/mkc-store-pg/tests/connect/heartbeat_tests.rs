//! Heartbeat recovery after retention removes an unreferenced replica.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::connect_replicas;

use crate::fixture::{REPLICA, database, time, write};

#[test]
fn heartbeat_recreates_a_deleted_replica_row() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let heartbeat_at = |connection: &mut PgConnection| {
        connect_replicas::table
            .find(REPLICA)
            .select(connect_replicas::heartbeat_at)
            .first::<DateTime<Utc>>(connection)
            .optional()
            .unwrap()
    };

    let first = time("2026-12-04T12:00:30Z");
    write(store.as_ref(), |queries| {
        queries.heartbeat_connect_replica(REPLICA, first)
    });
    assert_eq!(heartbeat_at(&mut connection), Some(first));
    assert_eq!(
        diesel::delete(connect_replicas::table.find(REPLICA))
            .execute(&mut connection)
            .unwrap(),
        1
    );
    assert_eq!(heartbeat_at(&mut connection), None);

    let second = time("2026-12-04T12:01:00Z");
    write(store.as_ref(), |queries| {
        queries.heartbeat_connect_replica(REPLICA, second)
    });
    assert_eq!(heartbeat_at(&mut connection), Some(second));
}
