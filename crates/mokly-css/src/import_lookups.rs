//! The watch paths of a failed stylesheet compile travel with its import error.

use std::fmt;
use std::sync::Arc;

use mokly_source_interface::read_states::ReadStates;

use crate::watch_inputs::WatchInputs;

/// The files that a compile read or looked for before an import failed.
#[derive(Clone)]
pub struct ImportLookups {
    /// The mapped watch paths of these files.
    pub inputs: WatchInputs,
    /// The state of each file when the failed preparation first read it.
    pub reads: Arc<ReadStates>,
}

impl fmt::Debug for ImportLookups {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ImportLookups")
            .field("inputs", &self.inputs)
            .finish_non_exhaustive()
    }
}
