//! Script snapshot reads and record the inputs of each reservation attempt.

use std::array;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use mkc_domain::blob::BlobHash;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::blob::{Blob, BlobsMock, PublicationFile};
use mkc_store_interface::publication::PublicationsMock;
use mkc_store_interface::publication_event::PublicationEventsMock;
use unimock::{MockFn, Unimock, matching};

use crate::ingest::PublicationIngest;
use crate::transaction::{QueryWork, TransactionsMock};

use super::support::reservation_ingest;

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

/// Run the transaction callback once for each supplied snapshot.
pub(super) fn record_queries<const N: usize>(
    snapshots: [HashMap<BlobHash, Blob>; N],
) -> (PublicationIngest, [Arc<Mutex<Calls>>; N]) {
    let calls = array::from_fn(|_| Arc::new(Mutex::new(Calls::default())));
    let queries: Vec<_> = snapshots
        .into_iter()
        .zip(&calls)
        .map(|(snapshot, calls)| record_attempt(snapshot, calls))
        .collect();
    let transactions = Unimock::new(
        TransactionsMock::run
            .next_call(matching!(false, _))
            .answers_arc(Arc::new(move |_, _, work: &mut QueryWork<'_>| {
                for attempt in &queries {
                    work(&mut attempt.clone())?;
                }
                Ok(())
            })),
    );
    (reservation_ingest(Arc::new(transactions)), calls)
}

fn record_attempt(snapshot: HashMap<BlobHash, Blob>, calls: &Arc<Mutex<Calls>>) -> Unimock {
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
    ))
    .no_verify_in_drop()
}
