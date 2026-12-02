//! Observe reservation lock order with an existing or a new lowest hash.

use std::sync::mpsc;
use std::thread::{self, JoinHandle};

use diesel::prelude::*;
use diesel::sql_types::{Bool, Integer};
use mkc_db::schema::publication::blobs;
use mkc_domain::blob::BlobKey;
use mkc_store_interface::blob::Blob;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::blob_reservation_fixtures::{blob, blob_record, insert_blob, stored_blobs};
use super::fixtures::{Database, database};
use super::records::validating_publication;

#[derive(QueryableByName)]
struct WaitingRow {
    #[diesel(sql_type = Bool)]
    waiting: bool,
}

#[test]
fn reserve_blobs_locks_lower_existing_hash_before_inserting_higher_hash() {
    let Some(mut db) = database() else { return };
    let project = validating_publication(&db).project_id;
    let low = blob(project, 1);
    let high = blob(project, 2);
    insert_blob(&mut db.connection, &low).unwrap();

    diesel::sql_query("BEGIN")
        .execute(&mut db.connection)
        .unwrap();
    let locked = blobs::table
        .find((project.0, low.key.hash.as_str()))
        .select(blobs::hash)
        .for_update()
        .get_result::<String>(&mut db.connection)
        .unwrap();
    assert_eq!(locked, low.key.hash.as_str());
    let (reservation, waiting) = start_reservation(&mut db, &low, &high);

    diesel::sql_query("SAVEPOINT probe")
        .execute(&mut db.connection)
        .unwrap();
    let probe = insert_blob(&mut db.connection, &high);
    diesel::sql_query("ROLLBACK TO SAVEPOINT probe")
        .execute(&mut db.connection)
        .unwrap();
    diesel::sql_query("COMMIT")
        .execute(&mut db.connection)
        .unwrap();
    let outcome = reservation.join().unwrap();

    assert!(
        waiting,
        "reservation did not wait on the observer's lower existing hash"
    );
    assert!(
        matches!(probe, Ok(1)) && outcome.is_ok(),
        "higher hash insert must succeed without a deadlock while reservation waits on the lower hash: probe={probe:?}, reservation={outcome:?}"
    );
    assert_eq!(
        stored_blobs(&mut db.connection),
        [blob_record(&low), blob_record(&high)]
    );
}

#[test]
fn reserve_blobs_inserts_lower_new_hash_before_locking_higher_hash() {
    let Some(mut db) = database() else { return };
    let project = validating_publication(&db).project_id;
    let low = blob(project, 1);
    let high = blob(project, 2);
    insert_blob(&mut db.connection, &high).unwrap();

    diesel::sql_query("BEGIN")
        .execute(&mut db.connection)
        .unwrap();
    let observer_low = Blob {
        key: BlobKey {
            incarnation: Uuid::from_u128(100),
            ..low.key.clone()
        },
        ..low.clone()
    };
    assert_eq!(insert_blob(&mut db.connection, &observer_low).unwrap(), 1);
    let (reservation, waiting) = start_reservation(&mut db, &low, &high);

    let probe = blobs::table
        .find((project.0, high.key.hash.as_str()))
        .select(blobs::hash)
        .for_update()
        .no_wait()
        .get_result::<String>(&mut db.connection);
    diesel::sql_query("ROLLBACK")
        .execute(&mut db.connection)
        .unwrap();
    let outcome = reservation.join().unwrap();

    assert!(
        waiting,
        "reservation did not wait on the observer's lower new hash"
    );
    assert!(
        matches!(&probe, Ok(hash) if hash == high.key.hash.as_str()),
        "higher hash must still be available for a row lock while reservation waits on the lower insert: {probe:?}"
    );
    outcome.unwrap();
    assert_eq!(
        stored_blobs(&mut db.connection),
        [blob_record(&low), blob_record(&high)]
    );
}

fn start_reservation(db: &mut Database, low: &Blob, high: &Blob) -> (JoinHandle<Result<()>>, bool) {
    let observer_pid = diesel::select(diesel::dsl::sql::<Integer>("pg_backend_pid()"))
        .get_result::<i32>(&mut db.connection)
        .unwrap();
    let input = [high.clone(), low.clone()];
    let store = db.store.clone();
    let (started, proceed) = mpsc::sync_channel(0);
    let reservation = thread::spawn(move || {
        let mut started = Some(started);
        store.transaction(&mut Callback(&mut |queries| {
            if let Some(started) = started.take() {
                started.send(()).unwrap();
            }
            queries.reserve_blobs(&input)
        }))
    });
    proceed.recv().unwrap();
    let waiting = (0..1_000).any(|_| {
        diesel::sql_query(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS waiting",
        )
        .bind::<Integer, _>(observer_pid)
        .get_result::<WaitingRow>(&mut db.connection)
        .unwrap()
        .waiting
    });
    (reservation, waiting)
}
