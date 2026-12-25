//! Delivery-only stylesheet watch metadata stays separate from compiled input identities.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

/// Exact physical candidates and the dependency folder that admits each dependency input.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct WatchInputs {
    /// Written repair paths and admitted physical candidates.
    pub files: BTreeSet<String>,
    /// Selected or nested dependency folders, keyed by their exact candidate paths.
    pub dependency_roots: BTreeMap<String, PathBuf>,
    /// The real path that each file had when it was mapped, or none for an absent file. A file
    /// whose projection failed has no entry.
    pub targets: BTreeMap<String, Option<PathBuf>>,
}
