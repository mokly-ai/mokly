//! Blob reference reservation and ready-winner discovery.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_mokly_contract::bundle::PlanBundle;
use mkc_mokly_contract::error::Rejection;
use mkc_mokly_contract::inventory::MARKER_PATH;
use mkc_store_interface::blob::{Blob, PublicationFile};
use mkc_store_interface::publication::{Publication, PublicationFailure};
use mkc_store_interface::publication_event::{EventKind, PublicationEvent};
use mkc_store_interface::store::Queries;

use crate::error::{Error, ErrorResultExt, Result};
use crate::ingest::{PublicationIngest, UploadAuthorization};
use crate::upload_authorization::{UploadCommit, UploadPolicy};

use super::{Prepared, Reservation};

impl Reservation for PublicationIngest {
    fn reserve(
        &self,
        authorization: &UploadAuthorization,
        attempt: &Publication,
        bundle: &PlanBundle,
    ) -> Result<Prepared> {
        let candidates = self.candidates(attempt, bundle)?;
        let now = self.runtime.now();
        let event = PublicationEvent {
            id: self.runtime.id(),
            publication_id: attempt.id,
            kind: EventKind::Validating,
            created_at: now,
        };
        let failed = PublicationEvent {
            id: self.runtime.id(),
            kind: EventKind::Failed,
            ..event.clone()
        };
        let distinct_hashes = candidates
            .iter()
            .map(|candidate| &candidate.key.hash)
            .collect::<HashSet<_>>()
            .len();
        let mut prepared = Prepared {
            files: Vec::new(),
            pending: Vec::new(),
            existing: None,
            file_count: candidates.len(),
            distinct_hashes,
        };
        self.transactions.run(false, &mut |queries| {
            prepared.files.clear();
            prepared.pending.clear();
            prepared.existing = None;
            prepared.file_count = candidates.len();
            prepared.distinct_hashes = distinct_hashes;
            let mut authorized = self.check(queries, authorization, None, now)?;
            authorized.scope(attempt)?;
            let metadata = authorized.metadata(bundle.manifest())?;
            if !queries
                .validate_publication(attempt.id, &metadata)
                .context("enter publication validation")?
            {
                return Err(Error::Expired);
            }
            let existing = queries
                .publication_by_identity(
                    authorized.project.id,
                    &metadata.head_sha,
                    &metadata.config_path,
                )
                .context("find validated replay winner")?;
            if let Some(publication) = existing {
                prepared.existing = Some(publication.clone());
                queries
                    .fail_publication(attempt.id, PublicationFailure::Superseded)
                    .context("record replay attempt")?;
                queries
                    .insert_publication_event(&failed)
                    .context("record replay outcome")?;
                authorized.touch_token(queries, now)?;
                return Ok(());
            }
            reserve_candidates(queries, &candidates, now, &mut prepared)?;
            queries
                .insert_publication_event(&event)
                .context("record validated index reservation")?;
            Ok(())
        })?;
        Ok(prepared)
    }
}

/// A rejection in the first snapshot decides the plan without reserving blobs
/// or attaching paths. Check the snapshot rows in hash order before either
/// write. Supply a fresh row for each hash to the ordered reserve call because
/// Postgres checks each proposed insert before handling conflicts. Use the
/// snapshot row when it exists to attach paths and identify pending work.
fn reserve_candidates(
    queries: &mut dyn Queries,
    candidates: &[PublicationFile],
    now: DateTime<Utc>,
    prepared: &mut Prepared,
) -> Result<()> {
    let Some(first) = candidates.first() else {
        return Ok(());
    };
    let groups: Vec<_> = candidates
        .chunk_by(|left, right| left.key.hash == right.key.hash)
        .collect();
    let hashes: Vec<_> = groups
        .iter()
        .map(|group| group[0].key.hash.clone())
        .collect();
    let snapshot = queries
        .project_blobs(first.project_id, &hashes)
        .context("read project blob reservations")?;
    let existing: HashMap<_, _> = snapshot.iter().map(|blob| (&blob.key.hash, blob)).collect();
    let mut proposed_rows = Vec::with_capacity(groups.len());
    for group in &groups {
        let candidate = &group[0];
        let proposed = Blob {
            project_id: candidate.project_id,
            key: candidate.key.clone(),
            size: candidate.size,
            content_type: candidate.content_type.clone(),
            ref_count: 0,
            deleting: false,
            unreferenced_at: Some(now),
            stored_at: None,
        };
        let blob = existing
            .get(&proposed.key.hash)
            .copied()
            .unwrap_or(&proposed);
        if blob.deleting {
            return Err(Error::Unavailable);
        }
        if group.iter().any(|candidate| candidate.size != blob.size) {
            return Err(Error::InvalidBundle {
                reason: Rejection::ArtifactDigest,
            });
        }
        proposed_rows.push(proposed);
    }
    queries
        .reserve_blobs(&proposed_rows)
        .context("reserve project blobs")?;

    for (group, proposed) in groups.into_iter().zip(&proposed_rows) {
        let blob = existing
            .get(&proposed.key.hash)
            .copied()
            .unwrap_or(proposed);
        for (offset, candidate) in group.iter().enumerate() {
            let file = PublicationFile {
                key: blob.key.clone(),
                ..candidate.clone()
            };
            if offset == 0 && blob.stored_at.is_none() {
                prepared.pending.push(file.clone());
            }
            prepared.files.push(file);
        }
    }
    queries
        .insert_publication_files(&prepared.files)
        .context("attach reserved publication paths")?;
    Ok(())
}

trait Candidates {
    fn candidates(
        &self,
        attempt: &Publication,
        bundle: &PlanBundle,
    ) -> Result<Vec<PublicationFile>>;
}

impl Candidates for PublicationIngest {
    /// Every declared file plus the private marker, in bytewise hash and path
    /// order for this project. Reservation groups by hash for the snapshot read
    /// and the ordered reserve call, then attaches all paths in one batch call.
    fn candidates(
        &self,
        attempt: &Publication,
        bundle: &PlanBundle,
    ) -> Result<Vec<PublicationFile>> {
        let marker = bundle
            .artifacts()
            .into_iter()
            .find(|artifact| artifact.path == MARKER_PATH)
            .ok_or(Error::NotFound)?;
        let mut declared = Vec::with_capacity(bundle.inventory().files.len() + 1);
        declared.push((
            marker.path,
            BlobHash::digest(&marker.bytes),
            marker.bytes.len() as i64,
        ));
        for file in &bundle.inventory().files {
            let hash: BlobHash = file.sha256.parse().context("decode declared blob hash")?;
            let size = i64::try_from(file.size).context("size declared blob")?;
            declared.push((file.path.clone(), hash, size));
        }
        let mut candidates: Vec<_> = declared
            .into_iter()
            .map(|(path, hash, size)| PublicationFile {
                publication_id: attempt.id,
                project_id: attempt.project_id,
                key: BlobKey {
                    hash,
                    incarnation: self.runtime.id(),
                },
                content_type: mime_guess::from_path(&path)
                    .first_or_octet_stream()
                    .essence_str()
                    .to_owned(),
                path,
                size,
            })
            .collect();
        candidates.sort_by(|left, right| {
            left.key
                .hash
                .cmp(&right.key.hash)
                .then_with(|| left.path.cmp(&right.path))
        });
        Ok(candidates)
    }
}
