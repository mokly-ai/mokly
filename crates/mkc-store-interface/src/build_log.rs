//! Bounded log storage with permanent sequence identities and attempt fencing.

use std::ops::Range;

use chrono::{DateTime, Utc};
use mkc_domain::ids::{BuildId, ProjectId};
use uuid::Uuid;

use crate::build_state::{BuildStep, BuildStream};
use crate::error::Result;

/// Retained bytes for one attempt, step and output stream.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BuildLogChunk {
    /// Permanent per-build cursor, never reused across attempts.
    pub sequence: i64,
    /// Attempt that produced the bytes.
    pub attempt: i32,
    /// Step that produced the output, if known.
    pub step: Option<BuildStep>,
    /// Byte source.
    pub stream: BuildStream,
    /// Redacted bytes, from one through 65,536 bytes.
    pub bytes: Vec<u8>,
    /// Server append time.
    pub created_at: DateTime<Utc>,
}

/// One append, rejected when its operation no longer matches the last attempt.
#[derive(Clone, Debug)]
pub struct NewBuildLogChunk {
    /// Last attempt's permanent operation identity.
    pub attempt_operation_id: Uuid,
    /// Step, if known.
    pub step: Option<BuildStep>,
    /// Byte source.
    pub stream: BuildStream,
    /// Already-redacted, nonempty bytes, at most 65,536.
    pub bytes: Vec<u8>,
    /// Captured append time.
    pub created_at: DateTime<Utc>,
}

/// Result of appending one range of a publish stream.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BuildLogAppend {
    /// The log and its stream offset advanced together.
    Appended,
    /// The build is absent or its last attempt has a different operation ID.
    AttemptMismatch,
    /// The current range starts somewhere else in the same stream file.
    OffsetMismatch {
        /// File position through which the log already accounts for this stream.
        current_offset: u64,
    },
}

/// Retained log window; byte normalization belongs to the API.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BuildLogWindow {
    /// Ordered chunks after the requested cursor.
    pub chunks: Vec<BuildLogChunk>,
    /// Last returned sequence, or the supplied cursor if empty.
    pub next_after: i64,
    /// Terminal, flushed output with nothing after next_after.
    pub complete: bool,
    /// Last retained head sequence before elision.
    pub head_sequence: i64,
    /// Bytes removed from the latest attempt's rolling tail.
    pub elided_bytes: i64,
}

/// Query-only log append and reads.
#[unimock::unimock(api = BuildLogsMock)]
pub trait BuildLogs {
    /// Append one whole chunk under the one-MiB cap: to the head of at most
    /// 256 KiB while it fits and no chunk follows the head, else after it.
    /// Serializes on the build row and allocates from its atomic counter.
    /// Returns false for an absent or replaced attempt, including late writers.
    fn append_build_log(&mut self, build: BuildId, chunk: &NewBuildLogChunk) -> Result<bool>;
    /// Append one whole publish chunk under the same retention limits.
    /// The same statement advances the offset by the chunk's raw file bytes.
    /// The half-open file range must start at the stored offset, with null meaning zero.
    /// Like streamed output, this uses the last operation ID fence after an attempt ends.
    fn append_publish_log(
        &mut self,
        build: BuildId,
        chunk: &NewBuildLogChunk,
        file_offsets: Range<u64>,
    ) -> Result<BuildLogAppend>;
    /// Read up to 100 chunks or 256 KiB after a cursor, with at least one if any exist.
    fn build_log(
        &mut self,
        project: ProjectId,
        build: BuildId,
        after: i64,
        limit: i64,
    ) -> Result<Option<BuildLogWindow>>;
}
