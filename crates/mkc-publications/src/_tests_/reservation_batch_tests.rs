//! Plan reservations send ordered batches and check every hash before writing.

use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_mokly_contract::error::Rejection;
use mkc_mokly_contract::inventory::MARKER_PATH;
use mkc_store_interface::blob::Blob;

use crate::error::Error;
use crate::reservation::Reservation;

use super::reservation_fixture::{plan_with_conflicting_lengths, record_queries};
use super::support::{
    PROJECT, PUBLICATION, bundle, declared_reservation_paths, now, publication,
    reservation_authorization, reservation_blob_rows,
};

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
    let (ingest, calls) = record_queries(existing.clone());

    ingest
        .reserve(&reservation_authorization(), &publication(), &bundle)
        .unwrap();

    let calls = calls.lock().unwrap();
    assert_eq!(calls.validate_publication, 1);
    assert_eq!(calls.publication_by_identity, 1);
    assert_eq!(calls.events, 1);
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
    // The conflicting plan rewrites the marker, so only file hashes stay in both plans.
    let marker = bundle
        .artifacts()
        .into_iter()
        .find(|artifact| artifact.path == MARKER_PATH)
        .unwrap();
    let marker_hash = BlobHash::digest(&marker.bytes);
    let mut hashes: Vec<_> = valid
        .keys()
        .filter(|hash| **hash != marker_hash)
        .cloned()
        .collect();
    hashes.sort();
    assert!(
        hashes.len() >= 3,
        "fixture must have a good hash before two checked hashes"
    );

    let (conflicting, new_hash) = plan_with_conflicting_lengths(&bundle);
    assert!(!valid.contains_key(&new_hash));
    assert!(hashes[1] < new_hash);

    for (label, bundle, states, expected) in [
        (
            "deleting",
            &bundle,
            [(true, 0), (false, 0)],
            Rejected::Unavailable,
        ),
        (
            "size mismatch",
            &bundle,
            [(false, 1), (false, 0)],
            Rejected::ArtifactDigest,
        ),
        (
            "deleting before size mismatch",
            &bundle,
            [(true, 0), (false, 1)],
            Rejected::Unavailable,
        ),
        (
            "size mismatch before deleting",
            &bundle,
            [(false, 1), (true, 0)],
            Rejected::ArtifactDigest,
        ),
        (
            "deleting and size mismatch on one hash",
            &bundle,
            [(true, 1), (false, 0)],
            Rejected::Unavailable,
        ),
        (
            "conflicting lengths for a new hash",
            &conflicting,
            [(false, 0), (false, 0)],
            Rejected::ArtifactDigest,
        ),
        (
            "deleting before conflicting lengths for a new hash",
            &conflicting,
            [(true, 0), (false, 0)],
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
        let (ingest, calls) = record_queries(rows);
        let answer = match ingest.reserve(&reservation_authorization(), &publication(), bundle) {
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
    }
}
