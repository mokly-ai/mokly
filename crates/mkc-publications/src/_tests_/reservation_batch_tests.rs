//! Plan reservations send ordered batches and check every hash before writing.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_domain::ids::ProjectId;
use mkc_mokly_contract::error::Rejection;
use mkc_store_interface::blob::{Blob, BlobsMock, PublicationFile};
use mkc_store_interface::publication::PublicationsMock;
use mkc_store_interface::publication_event::PublicationEventsMock;
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;
use crate::reservation::Reservation;

use super::support::{
    PROJECT, PUBLICATION, bundle, declared_reservation_paths, now, publication,
    reservation_authorization, reservation_blob_rows, reservation_ingest, transactions,
};

#[derive(Default)]
struct Calls {
    validate_publication: usize,
    publication_by_identity: usize,
    events: usize,
    project_blobs: Vec<(ProjectId, Vec<BlobHash>)>,
    reserve_blobs: Vec<Vec<Blob>>,
    insert_publication_files: Vec<Vec<PublicationFile>>,
    blob: usize,
    insert_blob: usize,
    insert_publication_file: usize,
}

fn record_queries(rows: HashMap<BlobHash, Blob>) -> (Unimock, Arc<Mutex<Calls>>) {
    let rows = Arc::new(rows);
    let calls = Arc::new(Mutex::new(Calls::default()));
    let validate_publication = calls.clone();
    let publication_by_identity = calls.clone();
    let events = calls.clone();
    let project_blobs = calls.clone();
    let reserve_blobs = calls.clone();
    let insert_files = calls.clone();
    let blob = calls.clone();
    let insert_blob = calls.clone();
    let insert_file = calls.clone();
    let single_rows = rows.clone();
    let queries = Unimock::new((
        PublicationsMock::validate_publication
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, _| {
                validate_publication.lock().unwrap().validate_publication += 1;
                Ok(true)
            })),
        PublicationsMock::publication_by_identity
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                publication_by_identity
                    .lock()
                    .unwrap()
                    .publication_by_identity += 1;
                Ok(None)
            })),
        PublicationEventsMock::insert_publication_event
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                events.lock().unwrap().events += 1;
                Ok(())
            })),
        BlobsMock::project_blobs
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, project, hashes| {
                project_blobs
                    .lock()
                    .unwrap()
                    .project_blobs
                    .push((project, hashes.to_vec()));
                Ok(hashes
                    .iter()
                    .rev()
                    .filter_map(|hash| rows.get(hash).cloned())
                    .collect())
            })),
        BlobsMock::reserve_blobs
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, rows| {
                reserve_blobs
                    .lock()
                    .unwrap()
                    .reserve_blobs
                    .push(rows.to_vec());
                Ok(())
            })),
        BlobsMock::insert_publication_files
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, files| {
                insert_files
                    .lock()
                    .unwrap()
                    .insert_publication_files
                    .push(files.to_vec());
                Ok(())
            })),
        BlobsMock::blob
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, hash| {
                blob.lock().unwrap().blob += 1;
                Ok(single_rows.get(hash).cloned())
            })),
        BlobsMock::insert_blob
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                insert_blob.lock().unwrap().insert_blob += 1;
                Ok(())
            })),
        BlobsMock::insert_publication_file
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                insert_file.lock().unwrap().insert_publication_file += 1;
                Ok(())
            })),
    ))
    .no_verify_in_drop();
    (queries, calls)
}

#[test]
fn reservation_uses_one_batch_call_per_step_with_canonical_rows_and_paths() {
    let bundle = bundle();
    let mut declared = declared_reservation_paths(&bundle);
    declared.sort();
    let groups: Vec<_> = declared.chunk_by(|left, right| left.0 == right.0).collect();
    let hashes: Vec<_> = groups.iter().map(|group| group[0].0.clone()).collect();
    assert!(
        hashes.len() > 2,
        "fixture must have both existing and new hashes"
    );
    let mut existing = reservation_blob_rows(&bundle, Some(now()));
    existing.retain(|hash, _| hash == &hashes[0] || Some(hash) == hashes.last());
    let (queries, calls) = record_queries(existing.clone());
    let ingest = reservation_ingest(transactions(queries));

    ingest
        .reserve(&reservation_authorization(), &publication(), &bundle)
        .unwrap();

    let calls = calls.lock().unwrap();
    assert_eq!(calls.validate_publication, 1);
    assert_eq!(calls.publication_by_identity, 1);
    assert_eq!(calls.events, 1);
    assert_eq!(
        (calls.blob, calls.insert_blob, calls.insert_publication_file),
        (0, 0, 0),
        "reservation must make no single-row blob reads, blob inserts, or path inserts"
    );
    assert_eq!(calls.project_blobs, [(PROJECT, hashes)]);
    assert_eq!(calls.reserve_blobs.len(), 1);
    let rows = &calls.reserve_blobs[0];
    assert_eq!(rows.len(), groups.len());
    for (row, group) in rows.iter().zip(groups) {
        let (hash, path, size) = &group[0];
        let expected = Blob {
            project_id: PROJECT,
            key: BlobKey {
                hash: hash.clone(),
                incarnation: PUBLICATION.0,
            },
            size: *size,
            content_type: mime_guess::from_path(path)
                .first_or_octet_stream()
                .essence_str()
                .into(),
            ref_count: 0,
            deleting: false,
            unreferenced_at: Some(now()),
            stored_at: None,
        };
        assert_eq!(row.project_id, expected.project_id);
        assert_eq!(row.key, expected.key, "fresh reservation key for {hash}");
        assert_eq!(row.size, expected.size);
        assert_eq!(row.content_type, expected.content_type);
        assert_eq!(row.ref_count, expected.ref_count);
        assert_eq!(row.deleting, expected.deleting);
        assert_eq!(row.unreferenced_at, expected.unreferenced_at);
        assert_eq!(row.stored_at, expected.stored_at);
    }
    assert_eq!(calls.insert_publication_files.len(), 1);
    let files = &calls.insert_publication_files[0];
    assert_eq!(files.len(), declared.len());
    for (file, (hash, path, size)) in files.iter().zip(declared) {
        let incarnation = existing
            .get(&hash)
            .map_or(PUBLICATION.0, |row| row.key.incarnation);
        assert_eq!(file.key, BlobKey { hash, incarnation });
        assert_eq!(file.project_id, PROJECT);
        assert_eq!(file.publication_id, PUBLICATION);
        assert_eq!(file.path, path);
        assert_eq!(file.size, size);
        assert_eq!(
            file.content_type,
            mime_guess::from_path(&path)
                .first_or_octet_stream()
                .essence_str()
        );
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Rejected {
    Unavailable,
    ArtifactDigest,
}

#[test]
fn reservation_rejects_the_first_bad_hash_without_writing_blobs_or_paths() {
    let bundle = bundle();
    let valid = reservation_blob_rows(&bundle, None);
    let mut hashes: Vec<_> = valid.keys().cloned().collect();
    hashes.sort();
    assert!(
        hashes.len() >= 3,
        "fixture must have a good hash before two checked hashes"
    );

    for (label, states, expected) in [
        ("deleting", [(true, 0), (false, 0)], Rejected::Unavailable),
        (
            "size mismatch",
            [(false, 1), (false, 0)],
            Rejected::ArtifactDigest,
        ),
        (
            "deleting before size mismatch",
            [(true, 0), (false, 1)],
            Rejected::Unavailable,
        ),
        (
            "size mismatch before deleting",
            [(false, 1), (true, 0)],
            Rejected::ArtifactDigest,
        ),
        (
            "deleting and size mismatch on one hash",
            [(true, 1), (false, 0)],
            Rejected::Unavailable,
        ),
    ] {
        let mut rows = valid.clone();
        for (hash, (deleting, size_delta)) in hashes[1..3].iter().zip(states) {
            let row = rows.get_mut(hash).unwrap();
            row.deleting = deleting;
            row.size += size_delta;
            if deleting {
                row.ref_count = 0;
                row.unreferenced_at = Some(now());
            }
        }
        let (queries, calls) = record_queries(rows);
        let ingest = reservation_ingest(transactions(queries));
        let answer = match ingest.reserve(&reservation_authorization(), &publication(), &bundle) {
            Err(Error::Unavailable) => Some(Rejected::Unavailable),
            Err(Error::InvalidBundle {
                reason: Rejection::ArtifactDigest,
            }) => Some(Rejected::ArtifactDigest),
            _ => None,
        };
        assert_eq!(answer, Some(expected), "{label}");
        let calls = calls.lock().unwrap();
        assert_eq!(calls.validate_publication, 1, "{label}");
        assert_eq!(calls.publication_by_identity, 1, "{label}");
        assert_eq!(calls.events, 0, "{label}");
        assert!(
            calls.reserve_blobs.is_empty(),
            "{label}: rejected plan reserved a blob batch"
        );
        assert!(
            calls.insert_publication_files.is_empty(),
            "{label}: rejected plan attached a path batch"
        );
        assert_eq!(
            (calls.insert_blob, calls.insert_publication_file),
            (0, 0),
            "{label}: rejected plan wrote single rows before checking every hash"
        );
    }
}
