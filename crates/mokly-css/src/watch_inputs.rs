//! Delivery-only stylesheet watch metadata stays separate from compiled input identities.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use crate::types::Bundle;

/// Physical lookup inputs and the dependency folder that admits each dependency input.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct WatchInputs {
    /// Written repair paths and admitted physical candidates.
    pub files: BTreeSet<String>,
    /// The file names in each directory where a new file can change a lookup.
    pub directories: BTreeMap<String, BTreeSet<String>>,
    /// Selected or nested dependency folders, keyed by their exact candidate paths.
    pub dependency_roots: BTreeMap<String, PathBuf>,
}

impl WatchInputs {
    /// Add the inputs of one stylesheet. Two listings of a directory differ only when it
    /// changed between them, and `StylesheetBundler::settle` then gives the listing to keep.
    pub fn stylesheet(&mut self, bundle: &Bundle) {
        self.files.extend(bundle.resolution_files.iter().cloned());
        for (directory, names) in &bundle.resolution_directories {
            self.directories
                .entry(directory.clone())
                .or_insert_with(|| names.clone());
        }
        let roots = bundle.resolution_roots.iter();
        self.dependency_roots
            .extend(roots.map(|(path, root)| (path.clone(), root.clone())));
    }
}
