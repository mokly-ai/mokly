//! Reservation partitions every path from one representative per pending hash.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};

use mkc_domain::blob::BlobHash;
use mkc_mokly_contract::bundle::PlanBundle;
use mkc_store_interface::blob::{Blob, BlobsMock, PublicationFile};
use unimock::{MockFn, Unimock, matching};

use crate::ingest::PublicationIngest;
use crate::reservation::{Prepared, Reservation};
use crate::transaction::{QueryWork, Transactions, TransactionsMock};

use super::support::{
    PROJECT, bundle, declared_reservation_paths, now, publication, reservation_authorization,
    reservation_blob_rows, reservation_ingest, reservation_queries, transactions,
};

struct Harness {
    ingest: PublicationIngest,
    inserted: Arc<Mutex<Vec<Blob>>>,
    attached: Arc<Mutex<Vec<PublicationFile>>>,
}

fn harness(initial: HashMap<BlobHash, Blob>, expected_inserts: usize, runs: usize) -> Harness {
    let rows = Arc::new(Mutex::new(initial));
    let inserted = Arc::new(Mutex::new(Vec::new()));
    let attached = Arc::new(Mutex::new(Vec::new()));
    let read_rows = rows.clone();
    let write_rows = rows.clone();
    let recorded_inserts = inserted.clone();
    let recorded_files = attached.clone();
    let queries = Unimock::new((
        reservation_queries(runs),
        BlobsMock::project_blobs
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, project, hashes| {
                assert_eq!(project, PROJECT);
                let rows = read_rows.lock().unwrap();
                Ok(hashes
                    .iter()
                    .filter_map(|hash| rows.get(hash).cloned())
                    .collect())
            })),
        BlobsMock::reserve_blobs
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, blobs| {
                let mut rows = write_rows.lock().unwrap();
                let mut inserted = recorded_inserts.lock().unwrap();
                let before = inserted.len();
                for blob in blobs {
                    rows.entry(blob.key.hash.clone()).or_insert_with(|| {
                        inserted.push(blob.clone());
                        blob.clone()
                    });
                }
                assert_eq!(inserted.len() - before, expected_inserts);
                Ok(())
            })),
        BlobsMock::insert_publication_files
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, files| {
                recorded_files.lock().unwrap().extend_from_slice(files);
                Ok(())
            })),
    ));
    let transaction: Arc<dyn Transactions> = if runs == 1 {
        transactions(queries)
    } else {
        Arc::new(Unimock::new(
            TransactionsMock::run
                .next_call(matching!(false, _))
                .answers_arc(Arc::new(move |_, _, work: &mut QueryWork<'_>| {
                    for _ in 0..runs {
                        work(&mut queries.clone())?;
                    }
                    Ok(())
                })),
        ))
    };
    Harness {
        ingest: reservation_ingest(transaction),
        inserted,
        attached,
    }
}

fn reserve(harness: &Harness, bundle: &PlanBundle) -> Prepared {
    harness
        .ingest
        .reserve(&reservation_authorization(), &publication(), bundle)
        .unwrap()
}

fn distinct_hashes(bundle: &PlanBundle) -> HashSet<BlobHash> {
    declared_reservation_paths(bundle)
        .into_iter()
        .map(|(hash, _, _)| hash)
        .collect()
}

#[test]
fn new_blobs_are_pending_once_and_duplicate_paths_reuse_the_inserted_row() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let harness = harness(HashMap::new(), distinct.len(), 1);
    let prepared = reserve(&harness, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert_eq!(prepared.pending.len(), distinct.len());
    assert_eq!(harness.inserted.lock().unwrap().len(), distinct.len());
    assert_eq!(
        harness.attached.lock().unwrap().len(),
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
    let harness = harness(reservation_blob_rows(&bundle, Some(now())), 0, 1);
    let prepared = reserve(&harness, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert!(prepared.pending.is_empty());
    assert!(harness.inserted.lock().unwrap().is_empty());
}

#[test]
fn reserved_but_unstored_blobs_remain_distinct_pending_work() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let harness = harness(reservation_blob_rows(&bundle, None), 0, 1);
    let prepared = reserve(&harness, &bundle);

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
    assert!(harness.inserted.lock().unwrap().is_empty());
}

#[test]
fn transaction_retries_rebuild_files_and_pending_without_duplicates() {
    let bundle = bundle();
    let distinct = distinct_hashes(&bundle);
    let harness = harness(reservation_blob_rows(&bundle, None), 0, 2);
    let prepared = reserve(&harness, &bundle);

    assert_eq!(
        prepared.files.len(),
        declared_reservation_paths(&bundle).len()
    );
    assert_eq!(prepared.pending.len(), distinct.len());
    assert!(prepared.existing.is_none());
    assert_eq!(
        harness.attached.lock().unwrap().len(),
        declared_reservation_paths(&bundle).len() * 2
    );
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
    let harness = harness(HashMap::new(), distinct_hashes(&bundle).len(), 1);

    reserve(&harness, &bundle);

    let actual: Vec<_> = harness
        .attached
        .lock()
        .unwrap()
        .iter()
        .map(|file| (file.key.hash.clone(), file.path.clone()))
        .collect();
    assert_eq!(actual, expected);
}
