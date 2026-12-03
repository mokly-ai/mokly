//! Reservation partitions every path from one representative per pending hash.

use std::collections::{HashMap, HashSet};

use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_mokly_contract::bundle::PlanBundle;
use mkc_store_interface::blob::{Blob, PublicationFile};

use crate::ingest::PublicationIngest;
use crate::reservation::{Prepared, Reservation};

use super::reservation_fixture::{
    Calls, ReservationWrite, duplicate_paths, record_queries, record_retry,
};
use super::support::{
    PROJECT, PUBLICATION, bundle, declared_reservation_paths, now, publication,
    reservation_authorization, reservation_blob_rows,
};

fn reserve(ingest: &PublicationIngest, bundle: &PlanBundle) -> Prepared {
    let outcome = ingest.reserve(&reservation_authorization(), &publication(), bundle);
    assert!(
        outcome.is_ok(),
        "reservation must succeed: {:?}",
        outcome.as_ref().err()
    );
    outcome.unwrap()
}

fn distinct_hashes(bundle: &PlanBundle) -> HashSet<BlobHash> {
    declared_reservation_paths(bundle)
        .into_iter()
        .map(|(hash, _, _)| hash)
        .collect()
}

fn assert_reserved_rows(calls: &Calls, bundle: &PlanBundle) {
    assert_eq!(calls.validate_publication, 1);
    assert_eq!(calls.publication_by_identity, 1);
    assert_eq!(calls.project_blobs.len(), 1);
    assert_eq!(calls.project_blobs[0].0, PROJECT);
    assert_eq!(calls.reserve_blobs.len(), 1);
    let rows = &calls.reserve_blobs[0];
    let distinct = distinct_hashes(bundle);
    assert_eq!(rows.len(), distinct.len());
    assert_eq!(
        rows.iter()
            .map(|row| row.key.hash.clone())
            .collect::<HashSet<_>>(),
        distinct
    );
    for row in rows {
        assert_eq!(row.key.incarnation, PUBLICATION.0);
    }
}

fn assert_attached_paths<'a>(
    calls: &'a Calls,
    snapshot: &HashMap<BlobHash, Blob>,
) -> &'a [PublicationFile] {
    assert_eq!(calls.insert_publication_files.len(), 1);
    let files = &calls.insert_publication_files[0];
    for file in files {
        let incarnation = snapshot
            .get(&file.key.hash)
            .map_or(PUBLICATION.0, |row| row.key.incarnation);
        assert_eq!(
            file.key.incarnation, incarnation,
            "attached key for {}",
            file.path
        );
    }
    files
}

fn assert_batch_calls<'a>(
    calls: &'a Calls,
    snapshot: &HashMap<BlobHash, Blob>,
    bundle: &PlanBundle,
) -> &'a [PublicationFile] {
    assert_eq!(calls.events, 1);
    assert_reserved_rows(calls, bundle);
    assert_attached_paths(calls, snapshot)
}

#[test]
fn new_blobs_are_pending_once_and_duplicate_paths_reuse_the_inserted_row() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let snapshot = HashMap::new();
    let (ingest, calls) = record_queries(snapshot.clone());
    let prepared = reserve(&ingest, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert_eq!(prepared.pending.len(), distinct.len());
    assert_eq!(prepared.distinct_hashes, distinct.len());
    assert_eq!(
        assert_batch_calls(&calls.lock().unwrap(), &snapshot, &bundle).len(),
        declared_reservation_paths(&bundle).len()
    );
    assert!(
        distinct.iter().any(|hash| {
            prepared
                .files
                .iter()
                .filter(|file| &file.key.hash == hash)
                .count()
                > 1
                && prepared
                    .pending
                    .iter()
                    .filter(|file| &file.key.hash == hash)
                    .count()
                    == 1
        }),
        "fixture must exercise duplicate content under multiple paths"
    );
}

#[test]
fn durable_existing_blobs_are_reserved_without_becoming_pending() {
    let bundle = bundle();
    let snapshot = reservation_blob_rows(&bundle, Some(now()));
    let (ingest, calls) = record_queries(snapshot.clone());
    let prepared = reserve(&ingest, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert!(prepared.pending.is_empty());
    assert_batch_calls(&calls.lock().unwrap(), &snapshot, &bundle);
}

#[test]
fn reserved_but_unstored_blobs_remain_distinct_pending_work() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let snapshot = reservation_blob_rows(&bundle, None);
    let (ingest, calls) = record_queries(snapshot.clone());
    let prepared = reserve(&ingest, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert_eq!(
        prepared
            .pending
            .iter()
            .map(|file| file.key.hash.clone())
            .collect::<HashSet<_>>(),
        distinct
    );
    assert_eq!(prepared.pending.len(), distinct.len());
    assert_batch_calls(&calls.lock().unwrap(), &snapshot, &bundle);
}

#[test]
fn transaction_retries_rebuild_files_and_pending_without_duplicates() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let snapshot = reservation_blob_rows(&bundle, None);
    let (ingest, calls) = record_retry(
        snapshot.clone(),
        ReservationWrite::InsertPublicationEvent,
        snapshot.clone(),
    );
    let prepared = reserve(&ingest, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert_eq!(prepared.pending.len(), distinct.len());
    assert!(prepared.existing.is_none());
    let attached: usize = calls
        .iter()
        .map(|call| assert_batch_calls(&call.lock().unwrap(), &snapshot, &bundle).len())
        .sum();
    assert_eq!(attached, declared_reservation_paths(&bundle).len() * 2);
}

fn assert_pending_key(prepared: &Prepared, paths: &[(BlobHash, String, i64)], key: &BlobKey) {
    let pending: Vec<_> = prepared
        .pending
        .iter()
        .filter(|file| file.key.hash == key.hash)
        .map(|file| &file.key)
        .collect();
    assert_eq!(
        pending,
        [key],
        "the retry must list this hash once under the committing attempt's key"
    );
    let prepared_paths: Vec<_> = prepared
        .files
        .iter()
        .filter(|file| file.key.hash == key.hash)
        .map(|file| (&file.path, &file.key))
        .collect();
    let expected_paths: Vec<_> = paths.iter().map(|(_, path, _)| (path, key)).collect();
    assert_eq!(prepared_paths, expected_paths);
}

#[test]
fn transaction_retry_uses_fresh_key_when_snapshot_row_disappears() {
    let bundle = bundle();
    let paths = duplicate_paths(&bundle);
    let hash = &paths[0].0;
    let mut first = reservation_blob_rows(&bundle, Some(now()));
    first.retain(|existing, _| existing == hash);
    let second = HashMap::new();
    let (ingest, [first_calls, second_calls]) = record_retry(
        first.clone(),
        ReservationWrite::InsertPublicationFiles,
        second.clone(),
    );

    let prepared = reserve(&ingest, &bundle);

    let key = BlobKey {
        hash: hash.clone(),
        incarnation: PUBLICATION.0,
    };
    assert_pending_key(&prepared, &paths, &key);
    let first_calls = first_calls.lock().unwrap();
    assert_eq!(first_calls.events, 0);
    assert_reserved_rows(&first_calls, &bundle);
    assert_attached_paths(&first_calls, &first);
    assert_batch_calls(&second_calls.lock().unwrap(), &second, &bundle);
}

#[test]
fn transaction_retry_uses_pending_key_from_another_plan() {
    let bundle = bundle();
    let paths = duplicate_paths(&bundle);
    let hash = &paths[0].0;
    let mut second = reservation_blob_rows(&bundle, None);
    second.retain(|existing, _| existing == hash);
    let (ingest, [first_calls, second_calls]) = record_retry(
        HashMap::new(),
        ReservationWrite::ReserveBlobs,
        second.clone(),
    );

    let prepared = reserve(&ingest, &bundle);

    assert_pending_key(&prepared, &paths, &second[hash].key);
    let first_calls = first_calls.lock().unwrap();
    assert_eq!(first_calls.events, 0);
    assert_reserved_rows(&first_calls, &bundle);
    assert!(first_calls.insert_publication_files.is_empty());
    assert_batch_calls(&second_calls.lock().unwrap(), &second, &bundle);
}

#[test]
fn reservation_touches_blobs_by_hash_then_path() {
    let bundle = bundle();
    let mut expected: Vec<_> = declared_reservation_paths(&bundle)
        .into_iter()
        .map(|(hash, path, _)| (hash, path))
        .collect();
    expected.sort();
    let mut path_order = expected.clone();
    path_order.sort_by(|left, right| left.1.cmp(&right.1));
    assert_ne!(
        path_order, expected,
        "fixture must distinguish path and hash order"
    );
    let snapshot = HashMap::new();
    let (ingest, calls) = record_queries(snapshot.clone());

    reserve(&ingest, &bundle);

    let calls = calls.lock().unwrap();
    let actual: Vec<_> = assert_batch_calls(&calls, &snapshot, &bundle)
        .iter()
        .map(|file| (file.key.hash.clone(), file.path.clone()))
        .collect();
    assert_eq!(actual, expected);
}

#[path = "reservation_content_type_tests.rs"]
mod reservation_content_type_tests;
