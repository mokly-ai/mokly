//! Typed static-output failures and retained recovery causes.
//!
//! The text of each error is `Error::text` in `error_text.rs`: the crate tag
//! and Mokly's words as fixed parts, and the values as input parts.
//! `Display` writes the same text, so each sentence has one copy.

use std::io;
use std::path::{Path, PathBuf};

use mokly_graph::error::GraphError;
use mokly_model::detail_encoding::EncodeError;
use mokly_model::fixed::Fixed;
use mokly_model::output::error::FormatError;
use mokly_model::output::upload_fields::FieldError;
use thiserror::Error;

use crate::frame_probe_error::FrameProbeFailure;

/// Static output result.
pub type Result<T> = std::result::Result<T, Error>;

/// Failures that preserve the existing site or name retained recovery paths.
#[derive(Debug, Error)]
pub enum Error {
    /// A viewer module is not valid UTF-8.
    ModuleEncoding {
        /// Viewer package script route.
        path: String,
    },
    /// Output overlaps protected inputs or escapes its allowed root.
    Destination {
        /// Requested destination.
        path: PathBuf,
    },
    /// Nonempty output has no valid regular ownership marker.
    Unowned {
        /// Refused output.
        path: PathBuf,
        /// Known unexpected entries, relative to output.
        entries: Vec<String>,
    },
    /// A regular marker could not authorize replacement.
    Ownership {
        /// Refused output.
        path: PathBuf,
    },
    /// An unlisted or unsafe entry must survive replacement.
    Unexpected {
        /// Entry requiring user recovery.
        path: PathBuf,
    },
    /// The actual output contains entries outside its ownership inventory.
    UnexpectedEntries {
        /// Refused output directory.
        path: PathBuf,
        /// Sorted relative entries; presentation bounds the list.
        entries: Vec<String>,
    },
    /// Another writer or abandoned transaction owns this destination.
    Reserved {
        /// Exact reservation.
        path: PathBuf,
    },
    /// The originally accepted output or its alias changed.
    Replaced {
        /// Pinned output.
        path: PathBuf,
    },
    /// Input capture changed before installation.
    InputsChanged {
        /// Changed input.
        path: PathBuf,
    },
    /// Cancellation before the installation commit point.
    Cancelled,
    /// Portable path grammar failed before inventory insertion.
    Portable {
        /// Invalid relative output path.
        path: String,
    },
    /// The upload metadata cannot hold an input of the publication.
    UploadField {
        /// Rejected input and reason.
        source: FieldError,
    },
    /// Exact, case, or prefix collision in the complete output inventory.
    Collision {
        /// New path.
        path: String,
        /// Existing path.
        other: String,
    },
    /// A regular file exceeds its specified ceiling.
    TooLarge {
        /// Rejected file.
        path: String,
    },
    /// A family file exceeds the export ceiling.
    FamilyTooLarge {
        /// Family and how to reduce its size.
        source: EncodeError,
    },
    /// Recovery failed; both causes remain available for inspection.
    Recovery {
        /// Original failure.
        #[source]
        primary: Box<Error>,
        /// Cleanup or restore failure.
        cleanup: Box<Error>,
        /// Retained reservation or backup.
        path: PathBuf,
    },
    /// Installation succeeded but old files or reservation remain.
    Installed {
        /// Cleanup failure.
        source: Box<Error>,
        /// Retained path, possibly a partial backup.
        path: PathBuf,
    },
    /// No rendered entries can form a catalogue.
    Empty,
    /// Required package or generated output is absent or malformed.
    Invalid {
        /// Offending file or route.
        path: String,
    },
    /// Frame probe publication failed for a specific current document.
    FrameProbe {
        /// Generated document route.
        route: String,
        /// Typed metadata failure.
        reason: FrameProbeFailure,
    },
    /// A package script cannot be parsed as a module.
    ModuleSyntax {
        /// Script path.
        path: String,
        /// One-based parser line.
        line: usize,
        /// One-based parser column.
        column: usize,
    },
    /// A package module request does not resolve to an inventoried file.
    ModuleReference {
        /// Importing script.
        path: String,
        /// Decoded request.
        request: String,
    },
    /// A graph render failed without losing its diagnostic records.
    Render {
        /// Original render failure.
        source: Box<GraphError>,
    },
    /// Unexpected adapter failure keeps its typed cause.
    Internal(#[from] InternalError),
}

/// Adapter causes retained for diagnostics.
#[derive(Debug, Error)]
pub enum InternalError {
    /// The family layout names a detail missing from the projection.
    MissingDetail {
        /// Missing entry path.
        path: String,
    },
    /// The detail projection cannot be encoded.
    Detail {
        /// Original typed encoder failure.
        source: EncodeError,
    },
    /// An inventoried bundle module has no digest of its consumed source bytes.
    MissingModuleDigest {
        /// Inventoried repository module.
        path: PathBuf,
    },
    /// Shared comparison projection failed.
    Comparison {
        /// Typed projection cause.
        source: Box<mokly_compare::error::Error>,
    },
    /// The render stream ended before it supplied every planned document.
    IncompleteDocuments,
    /// The projection tasks ended before every entry detail was projected.
    IncompleteProjections,
    /// The detail stream ended before it wrote every entry detail.
    IncompleteDetails,
    /// A private record of before usage could not be encoded or decoded.
    BeforeUsage {
        /// Route whose usage could not round trip through the scratch store.
        route: String,
        /// Original codec failure.
        source: serde_json::Error,
    },
    /// The saved inputs of a live view could not be encoded.
    LiveMap {
        /// Route of the document whose map failed.
        route: String,
        /// Original codec failure.
        source: serde_json::Error,
    },
    /// The portable link destinations could not be encoded.
    LiveLinkTable {
        /// Generated table file.
        path: String,
        /// Original codec failure.
        source: serde_json::Error,
    },
    /// Filesystem operation failed.
    Io {
        /// Operation name, a word of Mokly's source.
        operation: Fixed,
        /// Exact path.
        path: PathBuf,
        /// OS cause.
        source: io::Error,
    },
    /// Platform no-replace rename failed.
    Rename {
        /// OS primitive cause.
        source: mokly_platform::error::Error,
    },
    /// Shared format validation failed.
    Format {
        /// Shared format cause.
        source: FormatError,
    },
    /// Source policy compilation failed.
    Catalogue {
        /// Typed configuration cause.
        source: Box<mokly_catalogue::error::CatalogueError>,
    },
    /// Source access failed.
    Source {
        /// Confined source failure.
        source: mokly_source_interface::error::SourceError,
    },
}

pub(crate) trait IoResult<T> {
    /// Keep an IO failure with the operation that failed, a `fixed!` word,
    /// and its path.
    fn at(self, operation: Fixed, path: &Path) -> Result<T>;
}
impl<T> IoResult<T> for io::Result<T> {
    #[track_caller]
    fn at(self, operation: Fixed, path: &Path) -> Result<T> {
        match self {
            Ok(value) => Ok(value),
            Err(source) => Err(InternalError::Io {
                operation,
                path: path.into(),
                source,
            }
            .into()),
        }
    }
}
