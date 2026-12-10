//! Parsed concurrency and launch settings from the composition root.

use std::num::NonZeroUsize;
use std::path::PathBuf;

/// Process launch settings supplied by the binary's composition root.
#[derive(Clone, Debug)]
pub struct Launch {
    /// The pool enables verified capture only when it owns a bundle store.
    pub capture_durability: bool,
    /// Selected Node program. The factory resolves a bare name through the
    /// absolute entries of the inherited PATH and a relative path against the
    /// current folder, at each start.
    pub node: PathBuf,
    /// Installed package's dist/sidecar.js.
    pub entry: PathBuf,
    /// Selected source root used as the worker's fixed working directory.
    pub repository: PathBuf,
    /// Exact package version expected by hello.
    pub version: String,
}

/// Maximum concurrency and optional common request deadline.
#[derive(Clone, Debug)]
pub struct PoolOptions {
    /// Any positive process count; processes start only when needed.
    pub size: NonZeroUsize,
    /// Environment override for the method's default deadline.
    pub timeout_ms: Option<u64>,
}

/// Which limits recycle a sidecar after a completed request.
#[derive(Clone, Copy, Debug)]
pub enum Recycling {
    /// Apply both the render count and resident memory limits.
    RenderCountAndMemory,
    /// Apply only the resident memory limit.
    MemoryOnly,
}

#[cfg(test)]
#[path = "_tests_/pool_options_tests.rs"]
mod pool_options_tests;
