//! Finalized static output and file payloads used by the viewer and Plan archive.

use std::path::PathBuf;

use bytes::Bytes;

use crate::output::ownership::Ownership;
use crate::output::upload::UploadMetadata;

/// One regular file's immutable final bytes.
#[derive(Clone, Debug)]
pub struct File {
    /// Portable path relative to the output directory.
    pub path: String,
    /// Exact bytes installed by the static output transaction.
    pub bytes: Bytes,
}

/// Finalized output and its ownership and publication metadata.
#[derive(Clone, Debug)]
pub struct Artifact {
    /// Installed output directory, without filesystem authority from its inventory.
    pub directory: PathBuf,
    /// Typed inventory from the same finalization that wrote the marker.
    pub ownership: Ownership,
    /// Publication envelope from the same finalization that wrote its bytes.
    pub metadata: Option<UploadMetadata>,
}
