//! The watch paths of a failed stylesheet compile travel with its error.

use std::collections::BTreeSet;
use std::fmt;
use std::sync::Arc;

use mokly_source_interface::read_states::ReadStates;

use crate::dependencies::DirectoryDependency;
use crate::watch_inputs::WatchInputs;

/// The files that a compile read or looked for before it failed.
#[derive(Clone)]
pub struct CompileLookups {
    /// The mapped watch paths of these files.
    pub inputs: WatchInputs,
    /// The folders that PostCSS plugins reported, where a new file can repair the compile.
    pub reported: BTreeSet<DirectoryDependency>,
    /// The state of each file when the failed preparation first read it.
    pub reads: Arc<ReadStates>,
}

impl fmt::Debug for CompileLookups {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("CompileLookups")
            .field("inputs", &self.inputs)
            .field("reported", &self.reported)
            .finish_non_exhaustive()
    }
}
