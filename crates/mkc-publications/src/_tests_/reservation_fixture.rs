//! Script snapshot reads and record the inputs of each reservation attempt.

use std::array;
use std::collections::HashMap;
use std::io::{self, Read};
use std::sync::{Arc, Mutex};

use diesel::result::{self, DatabaseErrorKind};
use mkc_domain::blob::BlobHash;
use mkc_domain::ids::ProjectId;
use mkc_mokly_contract::archive::{ArchiveFiles, TarballReader};
use mkc_mokly_contract::bundle::{ContractValidator, ENVELOPE_PATH, PlanBundle, UploadValidator};
use mkc_mokly_contract::error;
use mkc_mokly_contract::inventory::MARKER_PATH;
use mkc_mokly_contract::limits::Limits;
use mkc_mokly_contract::manifest::UploadManifest;
use mkc_mokly_contract::scanned_archive::ScannedArchive;
use mkc_store_interface::blob::{Blob, BlobsMock, PublicationFile};
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::publication::PublicationsMock;
use mkc_store_interface::publication_event::PublicationEventsMock;
use mkc_store_interface::store::{StoreMock, Transaction};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::ingest::PublicationIngest;
use crate::transaction::StoreTransactions;

use super::support::{declared_reservation_paths, reservation_ingest};

/// Calls received during one transaction attempt.
#[derive(Default)]
pub(super) struct Calls {
    /// Count of attempts to enter validation.
    pub(super) validate_publication: usize,
    /// Count of reads for a ready winner.
    pub(super) publication_by_identity: usize,
    /// Count of publication events.
    pub(super) events: usize,
    /// Project and hashes requested in each snapshot read.
    pub(super) project_blobs: Vec<(ProjectId, Vec<BlobHash>)>,
    /// Rows proposed in each reserve call.
    pub(super) reserve_blobs: Vec<Vec<Blob>>,
    /// Paths attached in each write call.
    pub(super) insert_publication_files: Vec<Vec<PublicationFile>>,
}

/// A write that can report a serialization failure on the first attempt.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ReservationWrite {
    /// Insert or lock the proposed blob rows.
    ReserveBlobs,
    /// Attach the publication paths.
    InsertPublicationFiles,
    /// Record the validating event after attaching paths.
    InsertPublicationEvent,
}

type Snapshot = HashMap<BlobHash, Blob>;

/// Run one reservation with a fixed snapshot.
pub(super) fn record_queries(snapshot: Snapshot) -> (PublicationIngest, Arc<Mutex<Calls>>) {
    let (ingest, [calls]) = record_attempts([(snapshot, None)]);
    (ingest, calls)
}

/// Fail a write in the first attempt and supply the second snapshot on retry.
pub(super) fn record_retry(
    first: Snapshot,
    write: ReservationWrite,
    second: Snapshot,
) -> (PublicationIngest, [Arc<Mutex<Calls>>; 2]) {
    record_attempts([(first, Some(write)), (second, None)])
}

fn record_attempts<const N: usize>(
    attempts: [(Snapshot, Option<ReservationWrite>); N],
) -> (PublicationIngest, [Arc<Mutex<Calls>>; N]) {
    let calls = array::from_fn(|_| Arc::new(Mutex::new(Calls::default())));
    let queries: Vec<_> = attempts
        .into_iter()
        .zip(&calls)
        .map(|((snapshot, failure), calls)| record_attempt(snapshot, failure, calls))
        .collect();
    let store = Unimock::new(
        StoreMock::transaction
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                let (last, earlier) = queries.split_last().unwrap();
                for attempt in earlier {
                    match work.run(&mut attempt.clone()) {
                        Err(error) if is_serialization_failure(&error) => {}
                        outcome => return outcome.map(|_| ()),
                    }
                }
                work.run(&mut last.clone()).map(|_| ())
            })),
    );
    let transactions = StoreTransactions {
        store: Arc::new(store),
    };
    (reservation_ingest(Arc::new(transactions)), calls)
}

fn is_serialization_failure(error: &Error) -> bool {
    let Error::Internal(source) = error else {
        return false;
    };
    source.source_chain().any(|source| {
        matches!(
            source.downcast_ref::<result::Error>(),
            Some(result::Error::DatabaseError(
                DatabaseErrorKind::SerializationFailure,
                _
            ))
        )
    })
}

fn complete_write(failure: Option<ReservationWrite>, write: ReservationWrite) -> Result<()> {
    if failure == Some(write) {
        return Err(Error::internal(result::Error::DatabaseError(
            DatabaseErrorKind::SerializationFailure,
            Box::new("controlled serialization conflict".to_owned()),
        )));
    }
    Ok(())
}

fn record_attempt(
    snapshot: Snapshot,
    failure: Option<ReservationWrite>,
    calls: &Arc<Mutex<Calls>>,
) -> Unimock {
    let validate = calls.clone();
    let identity = calls.clone();
    let events = calls.clone();
    let project_blobs = calls.clone();
    let reserve_blobs = calls.clone();
    let insert_files = calls.clone();
    Unimock::new((
        PublicationsMock::validate_publication
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, _| {
                validate.lock().unwrap().validate_publication += 1;
                Ok(true)
            })),
        PublicationsMock::publication_by_identity
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                identity.lock().unwrap().publication_by_identity += 1;
                Ok(None)
            })),
        PublicationEventsMock::insert_publication_event
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                events.lock().unwrap().events += 1;
                complete_write(failure, ReservationWrite::InsertPublicationEvent)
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
                    .filter_map(|hash| snapshot.get(hash).cloned())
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
                complete_write(failure, ReservationWrite::ReserveBlobs)
            })),
        BlobsMock::insert_publication_files
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, files| {
                insert_files
                    .lock()
                    .unwrap()
                    .insert_publication_files
                    .push(files.to_vec());
                complete_write(failure, ReservationWrite::InsertPublicationFiles)
            })),
    ))
    .no_verify_in_drop()
}

/// Return the sorted paths of one repeated hash in the standard plan fixture.
pub(super) fn duplicate_paths(bundle: &PlanBundle) -> Vec<(BlobHash, String, i64)> {
    let mut declared = declared_reservation_paths(bundle);
    declared.sort();
    declared
        .chunk_by(|left, right| left.0 == right.0)
        .find(|group| group.len() > 1)
        .unwrap()
        .to_vec()
}

/// Validate a plan whose inventory declares two different sizes for one hash.
pub(super) fn plan_with_conflicting_lengths(bundle: &PlanBundle) -> (PlanBundle, BlobHash) {
    let hash: BlobHash = "f".repeat(64).parse().unwrap();
    let mut artifacts: ArchiveFiles = bundle
        .artifacts()
        .into_iter()
        .map(|artifact| (artifact.path, artifact.bytes))
        .collect();
    let marker = artifacts.get_mut(MARKER_PATH).unwrap();
    let mut inventory: Value = serde_json::from_slice(marker).unwrap();
    let files = inventory["files"].as_array_mut().unwrap();
    for (path, size) in [("size-conflict-a.txt", 1), ("size-conflict-b.txt", 2)] {
        files.push(json!({"path": path, "sha256": hash.as_str(), "size": size}));
    }
    *marker = serde_json::to_vec(&inventory).unwrap().into();
    let validator = ContractValidator {
        reader: Arc::new(FixtureArchive(artifacts)),
        limits: Limits::default(),
    };
    (validator.validate(&mut io::empty()).unwrap(), hash)
}

struct FixtureArchive(ArchiveFiles);

impl TarballReader for FixtureArchive {
    fn read(&self, _source: &mut dyn Read, limits: Limits) -> error::Result<ScannedArchive> {
        ScannedArchive::from_files(self.0.clone(), limits)
    }

    fn read_with_envelope(
        &self,
        source: &mut dyn Read,
        limits: Limits,
        envelope: &mut Option<UploadManifest>,
    ) -> error::Result<ScannedArchive> {
        let archive = self.read(source, limits)?;
        *envelope = archive
            .files()
            .get(ENVELOPE_PATH)
            .and_then(|bytes| UploadManifest::parse(bytes, limits).ok());
        Ok(archive)
    }
}
