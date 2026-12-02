//! Batched statements preserve project scope, row contents and retry behavior.

use std::slice;

use chrono::Duration;
use diesel::prelude::*;
use diesel::result::{DatabaseErrorKind, Error as DieselError};
use mkc_db::schema::publication::{blobs, publication_files};
use mkc_store_interface::blob::PublicationFile;
use mkc_store_interface::error::Error;
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::blob_reservation_fixtures::{
    blob, blob_record, hash, insert_blob, stored_blobs, timestamp,
};
use super::fixtures::database;
use super::records::{file, validating_publication};

const ROWS: usize = 2_501;

#[test]
fn project_blobs_returns_only_the_requested_projects_rows_in_hash_order_across_chunks() {
    let Some(mut db) = database() else { return };
    let project = validating_publication(&db).project_id;
    let other_project = validating_publication(&db).project_id;
    let expected: Vec<_> = (0..ROWS)
        .step_by(3)
        .map(|index| blob(project, index))
        .collect();
    let mut requested: Vec<_> = (0..ROWS).rev().map(hash).collect();
    requested.push(hash(0));

    db.connection
        .transaction::<_, DieselError, _>(|connection| {
            for row in &expected {
                insert_blob(connection, row)?;
            }
            insert_blob(connection, &blob(project, ROWS))?;
            for index in (0..ROWS).filter(|index| index % 3 != 2) {
                let mut row = blob(other_project, index);
                row.key.incarnation = Uuid::from_u128((ROWS + index + 2) as u128);
                insert_blob(connection, &row)?;
            }
            Ok(())
        })
        .unwrap();
    let mut actual = Vec::new();
    db.store
        .transaction(&mut Callback(&mut |queries| {
            actual = queries.project_blobs(project, &requested)?;
            Ok(())
        }))
        .unwrap();

    assert_eq!(
        actual.len(),
        expected.len(),
        "snapshot must return every requested row of the project"
    );
    for (actual, expected) in actual.iter().zip(&expected) {
        assert_eq!(blob_record(actual), blob_record(expected));
    }
}

#[test]
fn reserve_blobs_inserts_new_rows_and_preserves_existing_rows_across_chunks() {
    let Some(mut db) = database() else { return };
    let project = validating_publication(&db).project_id;
    let mut expected: Vec<_> = (0..ROWS).map(|index| blob(project, index)).collect();
    let input: Vec<_> = (0..ROWS)
        .map(|index| {
            let mut row = expected[(73 * index) % ROWS].clone();
            row.ref_count = 10;
            row.deleting = true;
            row.stored_at = Some(timestamp());
            row
        })
        .collect();
    for (index, ref_count, deleting, durable) in [
        (0, 0, false, false),
        (500, 2, false, true),
        (1_000, 0, true, true),
        (1_001, 0, false, false),
        (2_000, 3, false, false),
        (2_500, 0, false, true),
    ] {
        let row = &mut expected[index];
        row.key.incarnation = Uuid::from_u128((ROWS + index + 1) as u128);
        row.size += 11;
        row.content_type = "text/plain".into();
        row.ref_count = ref_count;
        row.deleting = deleting;
        row.unreferenced_at = (ref_count == 0).then(|| timestamp() - Duration::minutes(1));
        row.stored_at = durable.then(timestamp);
        insert_blob(&mut db.connection, row).unwrap();
    }

    db.store
        .transaction(&mut Callback(&mut |queries| queries.reserve_blobs(&input)))
        .unwrap();

    let actual = stored_blobs(&mut db.connection);
    assert_eq!(
        actual.len(),
        expected.len(),
        "reservation must insert every missing blob"
    );
    for (actual, expected) in actual.into_iter().zip(&expected) {
        assert_eq!(actual, blob_record(expected));
    }
}

#[test]
fn reserve_blobs_rejects_duplicate_keys_before_any_chunk_writes() {
    let Some(mut db) = database() else { return };
    let project = validating_publication(&db).project_id;
    let mut input: Vec<_> = (0..ROWS).map(|index| blob(project, index)).collect();
    let mut duplicate = input[2_000].clone();
    duplicate.key.incarnation = Uuid::from_u128(10_000);
    input.insert(0, duplicate);

    db.store
        .transaction(&mut Callback(&mut |queries| {
            let error = queries
                .reserve_blobs(&input)
                .expect_err("duplicate blob keys must return an internal error");
            let Error::Internal(error) = error else {
                panic!("expected an internal error for duplicate blob keys, got {error:?}");
            };
            let source = error.source_chain().next().unwrap();
            assert_eq!(
                source.to_string(),
                format!(
                    "[mkc-store-pg/blob_reservation] duplicate blob {} for project {project}",
                    hash(2_000)
                )
            );
            assert!(source.downcast_ref::<DieselError>().is_none());
            Ok(())
        }))
        .unwrap();

    assert_eq!(stored_blobs(&mut db.connection).len(), 0);
}

#[test]
fn insert_publication_files_attaches_every_path_and_counts_its_reference_across_chunks() {
    let Some(mut db) = database() else { return };
    let publication = validating_publication(&db);
    let mut rows: Vec<_> = (0..7)
        .map(|index| blob(publication.project_id, index))
        .collect();
    for row in &rows {
        insert_blob(&mut db.connection, row).unwrap();
    }
    let expected: Vec<_> = (0..ROWS)
        .map(|index| {
            let row = &rows[index % rows.len()];
            PublicationFile {
                content_type: "text/html".into(),
                ..file(&publication, &format!("catalogue/{index:04}.html"), row)
            }
        })
        .collect();
    let input: Vec<_> = expected.iter().rev().cloned().collect();
    let mut actual = Vec::new();

    db.store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_publication_files(&input)?;
            actual = queries.publication_files(publication.id)?;
            Ok(())
        }))
        .unwrap();

    assert_eq!(
        actual.len(),
        expected.len(),
        "reservation must attach every path"
    );
    for (actual, expected) in actual.iter().zip(&expected) {
        assert_eq!(actual.publication_id, expected.publication_id);
        assert_eq!(actual.project_id, expected.project_id);
        assert_eq!(actual.path, expected.path);
        assert_eq!(actual.key, expected.key);
        assert_eq!(actual.content_type, expected.content_type);
        assert_eq!(actual.size, expected.size);
    }
    for (row, count) in rows.iter_mut().zip([358, 358, 357, 357, 357, 357, 357]) {
        row.ref_count = count;
        row.unreferenced_at = None;
    }
    assert_eq!(
        stored_blobs(&mut db.connection),
        rows.iter().map(blob_record).collect::<Vec<_>>()
    );
}

#[test]
fn blob_reservation_retries_when_collection_deletes_a_snapshot_row() {
    let Some(mut db) = database() else { return };
    let publication = validating_publication(&db);
    let row = blob(publication.project_id, 0);
    insert_blob(&mut db.connection, &row).unwrap();
    let hash = row.key.hash.as_str();
    let mut attempts = 0;
    let mut serialization_failure = false;

    let outcome = db.store.transaction(&mut Callback(&mut |queries| {
        attempts += 1;
        if attempts == 2 {
            return Ok(());
        }
        let seen = queries.project_blobs(publication.project_id, slice::from_ref(&row.key.hash))?;
        assert_eq!(
            seen.len(),
            1,
            "the first snapshot must see the blob before collection"
        );
        assert_eq!(blob_record(&seen[0]), blob_record(&row));
        let unreferenced = blobs::table
            .filter(blobs::project_id.eq(publication.project_id.0))
            .filter(blobs::hash.eq(hash))
            .filter(blobs::ref_count.eq(0));
        assert_eq!(
            diesel::update(unreferenced)
                .set(blobs::deleting.eq(true))
                .execute(&mut db.connection)
                .unwrap(),
            1
        );
        assert_eq!(
            diesel::delete(unreferenced.filter(blobs::deleting.eq(true)))
                .execute(&mut db.connection)
                .unwrap(),
            1
        );
        let result = queries.reserve_blobs(&seen).and_then(|()| {
            queries.insert_publication_files(&[file(&publication, "collected.txt", &seen[0])])
        });
        serialization_failure = matches!(&result, Err(Error::Internal(error)) if
            error.source_chain().any(|source| matches!(source.downcast_ref::<DieselError>(),
                Some(DieselError::DatabaseError(DatabaseErrorKind::SerializationFailure, _)))));
        result
    }));

    assert_eq!(attempts, 2, "the stale reservation must retry: {outcome:?}");
    outcome.unwrap();
    assert!(
        serialization_failure,
        "the stale reservation must fail with a serialization error"
    );
    assert_eq!(stored_blobs(&mut db.connection).len(), 0);
    assert_eq!(
        publication_files::table
            .count()
            .get_result::<i64>(&mut db.connection)
            .unwrap(),
        0
    );
}
