//! Prepare the Plan archive and locate files for content-addressed uploads.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::Arc;

use bytes::Bytes;
use mokly_model::output::artifact::{Artifact, File};
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::upload::UploadMetadata;
use mokly_model::output::validation::{
    FILE_COUNT_LIMIT, FILE_LIMIT, INDEX, MANIFEST, MARKER, digest,
};

use crate::archive::plan_archive;
use crate::error::{Error, OutputResult, Result};

/// Supplies one installed file after checking its length and SHA-256 against its entry.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BlobSourceMock))]
pub trait BlobSource: Send + Sync {
    /// Read a regular installed file without following its final link.
    fn read(&self, entry: &Entry) -> Result<Vec<u8>>;
}

/// Installed output with its prepared upload shared across captures.
#[derive(Clone)]
pub struct Finalized {
    prepared: Arc<Prepared>,
}

impl Finalized {
    /// Prepare a finalized model artifact once, before returning it from the build adapter.
    pub fn new(artifact: Artifact, source: Arc<dyn BlobSource>) -> Result<Self> {
        Ok(Self {
            prepared: Arc::new(Prepared::new(artifact, source)?),
        })
    }

    /// Finalized hashes, typed metadata and compressed Plan body.
    pub fn prepared(&self) -> &Prepared {
        &self.prepared
    }
}

/// Finished output boundary; captures share prepared bytes without hashing or compression.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = OutputSnapshotMock))]
pub trait OutputSnapshot: Send + Sync {
    /// Return the already prepared upload for the installed output.
    fn capture(&self) -> Result<Finalized>;
}

impl OutputSnapshot for Finalized {
    fn capture(&self) -> Result<Finalized> {
        Ok(self.clone())
    }
}

/// Validated immutable exchange input.
pub struct Prepared {
    /// Output directory retained for the caller.
    pub directory: PathBuf,
    /// Validated upload envelope.
    pub metadata: UploadMetadata,
    /// Marker entries used for digest membership and accounting.
    pub ownership: Ownership,
    /// Compressed Plan body, shared by every request round.
    pub archive: Bytes,
    plan_digests: BTreeMap<String, u64>,
    entries: BTreeMap<String, usize>,
    rebuilt: BTreeMap<String, Bytes>,
    source: Arc<dyn BlobSource>,
}

impl Prepared {
    /// Enforce upload limits and prepare the Plan once from finalized ownership.
    pub fn new(artifact: Artifact, source: Arc<dyn BlobSource>) -> Result<Self> {
        let Artifact {
            directory,
            ownership,
            metadata,
        } = artifact;
        if ownership.files.len() >= FILE_COUNT_LIMIT
            || ownership
                .files
                .iter()
                .any(|entry| entry.size > FILE_LIMIT as u64)
        {
            return Err(Error::TooLarge);
        }
        let metadata = metadata.ok_or(Error::InvalidBundle)?;
        let manifest: Bytes = metadata.bytes().upload()?.into();
        let marker: Bytes = ownership.bytes().upload()?.into();
        let index = ownership
            .files
            .iter()
            .find(|entry| entry.path == INDEX)
            .ok_or(Error::InvalidBundle)?;
        let index_bytes: Bytes = source.read(index)?.into();
        let manifest_digest = digest(&manifest);
        let plan_digests = BTreeMap::from([
            (manifest_digest.clone(), manifest.len() as u64),
            (digest(&marker), marker.len() as u64),
            (index.sha256.clone(), index_bytes.len() as u64),
        ]);
        let rebuilt = BTreeMap::from([(manifest_digest, manifest.clone())]);
        let archive = plan_archive(&[
            File {
                path: MANIFEST.to_owned(),
                bytes: manifest,
            },
            File {
                path: MARKER.to_owned(),
                bytes: marker,
            },
            File {
                path: INDEX.to_owned(),
                bytes: index_bytes,
            },
        ])?
        .into();
        let entries = ownership
            .files
            .iter()
            .enumerate()
            .map(|(index, entry)| (entry.sha256.clone(), index))
            .collect();
        Ok(Self {
            directory,
            metadata,
            ownership,
            archive,
            plan_digests,
            entries,
            rebuilt,
            source,
        })
    }

    /// Distinct digests listed in the marker.
    pub fn digests(&self) -> BTreeSet<String> {
        self.entries.keys().cloned().collect()
    }

    pub(crate) fn archived_digests(&self) -> BTreeSet<String> {
        self.plan_digests.keys().cloned().collect()
    }

    pub(crate) fn size(&self, digest: &str) -> Option<u64> {
        self.plan_digests
            .get(digest)
            .copied()
            .or_else(|| self.entry(digest).map(|entry| entry.size))
    }

    pub(crate) fn blob(&self, digest: &str) -> Result<Blob> {
        if let Some(bytes) = self.rebuilt.get(digest) {
            return Ok(Blob::Rebuilt(bytes.clone()));
        }
        let entry = self.entry(digest).ok_or(Error::InvalidBundle)?;
        Ok(Blob::Installed {
            entry: entry.clone(),
            source: self.source.clone(),
        })
    }

    fn entry(&self, digest: &str) -> Option<&Entry> {
        let &index = self.entries.get(digest)?;
        self.ownership
            .files
            .get(index)
            .filter(|entry| entry.sha256 == digest)
    }
}

pub(crate) enum Blob {
    Rebuilt(Bytes),
    Installed {
        entry: Entry,
        source: Arc<dyn BlobSource>,
    },
}

impl Blob {
    pub(crate) fn read(self) -> Result<Bytes> {
        match self {
            Self::Rebuilt(bytes) => Ok(bytes),
            Self::Installed { entry, source } => Ok(source.read(&entry)?.into()),
        }
    }
}
