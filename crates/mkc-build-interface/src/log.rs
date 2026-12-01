//! Redacted output and step progress delivered independently of stream reads.

use std::ops::Range;

use async_trait::async_trait;
use uuid::Uuid;

use crate::error::Result;
use crate::outcome::BuildStep;

/// Maximum bytes in one sink chunk.
pub const MAX_CHUNK_BYTES: usize = 64 * 1024;

/// Source of a redacted output chunk.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum BuildStream {
    /// Process standard output.
    Stdout,
    /// Process standard error.
    Stderr,
    /// Runner command and result lines.
    System,
}

/// Nonempty, redacted bytes from one attempt and step.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BuildLogChunk {
    /// Fences storage writes against another attempt.
    pub attempt_operation_id: Uuid,
    /// Step that produced the output.
    pub step: BuildStep,
    /// Source stream.
    pub stream: BuildStream,
    /// Half-open range of raw file bytes represented by this publish chunk.
    /// Streamed processes and system lines have no file offsets.
    pub file_offsets: Option<Range<u64>>,
    /// At most 64 KiB; readers later normalize terminal bytes.
    pub bytes: Vec<u8>,
}

/// Injectable sink for build progress and redacted output.
#[unimock::unimock(api = BuildLogSinkMock)]
#[async_trait]
pub trait BuildLogSink: Send + Sync {
    /// Receive the sandbox's opaque provider reference before checkout starts.
    async fn sandbox_acquired(&self, attempt_operation_id: Uuid, provider_ref: &str) -> Result<()>;
    /// Record step progress before its first process.
    async fn step_started(&self, attempt_operation_id: Uuid, step: BuildStep) -> Result<()>;
    /// Persist one redacted chunk off the provider output's reading task.
    /// A publish offset conflict gives the runner the current cursor for that stream.
    /// Other failures end the attempt as infrastructure failure.
    async fn write(&self, chunk: BuildLogChunk) -> Result<()>;
}
