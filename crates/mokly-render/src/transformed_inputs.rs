//! The inputs of the transforms of one stylesheet attempt.

use std::collections::BTreeSet;

use mokly_sidecar::failed_lookups::FailedLookups;

/// The files that the transforms of an attempt read or looked for.
#[derive(Default)]
pub(crate) struct TransformedInputs {
    /// The files of the finished transforms.
    pub(crate) files: BTreeSet<String>,
    /// Their candidate Storybook folders and the links on the way.
    pub(crate) folders: BTreeSet<String>,
    /// The files of a failed transform with their states.
    pub(crate) failed: FailedLookups,
    /// The files that changed after a transform read them.
    pub(crate) replaced: BTreeSet<String>,
}
