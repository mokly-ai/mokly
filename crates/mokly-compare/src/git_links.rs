//! The written targets of the symbolic links of a commit.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_git::identity::RepoPath;
use mokly_git::tree::Mode;
use mokly_source_interface::error::Result;

use crate::git_tree::GitTree;

/// Each link that a caller read, with its target. A target that names no path is absent.
pub(crate) type LinkTargets = BTreeMap<RepoPath, Option<PathBuf>>;

impl GitTree {
    /// Read the target of a link once. Git stores it as a file of its own.
    pub(crate) fn link_target(&self, path: &Path) -> Result<Option<PathBuf>> {
        let Some(name) = self.relative(path)? else {
            return Ok(None);
        };
        if let Err(source) = self.sources.ensure(std::slice::from_ref(&name)) {
            return Err(self.failed("read link", path, source));
        }
        let index = self.index(path)?;
        if index
            .entries
            .get(&name)
            .is_none_or(|entry| entry.mode != Mode::Symlink)
        {
            return Ok(None);
        }
        let links = || self.links.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(target) = links().get(&name) {
            return Ok(target.clone());
        }
        let bytes = match self.sources.read_link(&name) {
            Ok(bytes) => bytes,
            Err(source) => return Err(self.failed("read link", path, source)),
        };
        let target = written_target(bytes).map(PathBuf::from);
        links().insert(name, target.clone());
        Ok(target)
    }
}

/// The target that the bytes of a link give, or none when they name no path.
pub(crate) fn written_target(bytes: Vec<u8>) -> Option<String> {
    String::from_utf8(bytes)
        .ok()
        .filter(|target| !target.is_empty() && !target.contains('\0'))
}

#[cfg(test)]
#[path = "_tests_/git_links_tests.rs"]
mod git_links_tests;
