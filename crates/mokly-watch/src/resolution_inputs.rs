//! Each external resolution input keeps its own admitting dependency folder.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// The repository, the admitting folder of each dependency input, and the cache locations.
pub(crate) struct Admission<'a> {
    pub(crate) repository: &'a Path,
    pub(crate) roots: &'a BTreeMap<String, PathBuf>,
    pub(crate) cache: Option<&'a Path>,
    pub(crate) namespace: Option<&'a Path>,
}

impl Admission<'_> {
    /// The watch path of an input and its admitting folder, or none for an escaped input.
    pub(crate) fn admit(&self, input: &str) -> Option<(PathBuf, Option<PathBuf>)> {
        let path = self.repository.join(input);
        let root = self.roots.get(input);
        if path.starts_with(self.repository) {
            return Some((path, root.cloned()));
        }
        let root = root?;
        let cache = self.cache?;
        if !path.starts_with(root)
            || path.starts_with(cache)
            || root.starts_with(cache)
            || self
                .namespace
                .is_some_and(|namespace| path.starts_with(namespace) || root.starts_with(namespace))
        {
            return None;
        }
        Some((path, Some(root.clone())))
    }
}
