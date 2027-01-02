//! Object-safe filesystem and Git-tree boundary.

use std::collections::BTreeSet;
use std::io::Cursor;
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use sha2::{Digest, Sha256};

use crate::error::Result;
use crate::read_evidence::ReadBaseline;
use crate::stream::{OpenedSource, SourceStream};

/// The most symbolic links that the host follows for one path.
pub const LINK_LIMIT: usize = if cfg!(target_vendor = "apple") {
    32
} else if cfg!(windows) {
    63
} else {
    40
};

/// An entry's kind before following any symbolic link.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum FileKind {
    /// Regular file.
    File,
    /// Directory.
    Directory,
    /// Symbolic link, never traversed below a root.
    Symlink,
    /// Another repository's commit in a Git tree. A checkout holds it as a folder.
    Submodule,
    /// FIFO, socket, device, or another non-source node.
    Other,
}

/// A projected node, with symbolic links resolved by the tree adapter.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Node {
    /// Physical or tree-local canonical identity.
    pub identity: PathBuf,
    /// Kind of the lexical node before following the final symbolic link.
    pub lexical_kind: FileKind,
    /// Kind of the projected target.
    pub kind: FileKind,
}

/// One directory child; the kind describes the lexical entry.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Child {
    /// Child basename, with no directory separators.
    /// Adapters omit names the host cannot hold as one native path component and
    /// list affected regular files through [`SourceTree::non_native_paths`].
    pub name: String,
    /// Kind without following links.
    pub kind: FileKind,
}

/// Check whether this host parses the name as one unchanged normal path component.
pub fn is_native_name(name: &str) -> bool {
    let mut components = Path::new(name).components();
    matches!(components.next(), Some(Component::Normal(part)) if part == name)
        && components.next().is_none()
}

/// Read-only source access. All paths belong to the adapter's source tree.
/// Missing and replaced paths project to `None`. Reads preserve their errors.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = SourceTreeMock))]
pub trait SourceTree: Send + Sync {
    /// Return a native file-object identity for live inputs, independent of path aliases.
    fn file_object(&self, _path: &Path) -> Result<Option<String>> {
        Ok(None)
    }
    /// Retain a consumer's baseline without rereading or upgrading its coverage.
    /// Static admission observes it; ordinary source adapters need no ledger.
    fn observe_input(&self, _path: &Path, _baseline: &ReadBaseline) -> Result<()> {
        Ok(())
    }
    /// Keep one path's range observations together for a single verification pass.
    fn observe_inputs(&self, path: &Path, baselines: &BTreeSet<ReadBaseline>) -> Result<()> {
        for baseline in baselines {
            self.observe_input(path, baseline)?;
        }
        Ok(())
    }
    /// Forward a pinned source proof without reading a working-tree alias. `name` is the path
    /// of the source in its repository.
    fn observe_pinned_input(
        &self,
        _path: &Path,
        _name: &Path,
        _baseline: &ReadBaseline,
        _pinned_digest: Option<&str>,
    ) -> Result<()> {
        Ok(())
    }
    /// Resolve a repository, root, or candidate identity once per pass.
    fn project(&self, path: &Path) -> Result<Option<Node>>;
    /// Return the written target of the symbolic link at a path, or none for another entry and
    /// for an absent one. The folder of the path is real. So a caller can follow a path whose
    /// links lead from one tree to another.
    fn link(&self, path: &Path) -> Result<Option<PathBuf>>;
    /// Return the path of the physical file or directory below a path, the same for
    /// every link that reaches it. An adapter whose projections keep logical identities
    /// overrides it.
    fn physical(&self, path: &Path) -> Result<Option<PathBuf>> {
        Ok(self.project(path)?.map(|node| node.identity))
    }
    /// Return the real directory that a path selects, or none for another entry. An adapter
    /// whose projections keep the written names of packages overrides it.
    fn directory(&self, path: &Path) -> Result<Option<PathBuf>> {
        let node = self.project(path)?;
        Ok(node
            .filter(|node| node.kind == FileKind::Directory)
            .map(|node| node.identity))
    }
    /// List direct children of a projected directory identity without following links.
    /// Omit names the host cannot hold as one native path component and list
    /// affected regular files through [`Self::non_native_paths`].
    fn children(&self, path: &Path) -> Result<Vec<Child>>;
    /// List regular files below a projected directory identity that `children`
    /// omits because their Git names cannot form native paths on this host.
    /// Each path is relative to the directory, with `/` between Git name parts.
    /// The order is unspecified. Listing errors follow `children`.
    fn non_native_paths(&self, path: &Path) -> Result<Vec<String>>;
    /// Read the bytes of one confined, inventoried source.
    fn read(&self, path: &Path) -> Result<Vec<u8>>;
    /// Hint a confined read set. Adapters may batch these exact paths only.
    fn prefetch(&self, _paths: &[PathBuf]) -> Result<()> {
        Ok(())
    }
    /// Hint exact paths that later projections ask for, so that an adapter can load
    /// their metadata together. It reads no bytes and reports no error: each later
    /// projection keeps its own answer and its own error.
    fn hint_projections(&self, _paths: &[PathBuf]) {}
    /// Read public resource bytes without retaining them in a source snapshot.
    fn read_public(&self, path: &Path) -> Result<Vec<u8>> {
        self.read(path)
    }
    /// Open an opaque source for chunked delivery without source-snapshot retention.
    fn open_stream(&self, path: &Path) -> Result<Box<dyn SourceStream>> {
        let bytes = self.read_public(path)?;
        Ok(Box::new(OpenedSource {
            length: bytes.len() as u64,
            reader: Box::new(Cursor::new(bytes)),
        }))
    }
    /// Hash opaque input without promoting its payload into a private source cache.
    fn digest_unretained(&self, path: &Path) -> Result<String> {
        self.digest(path)
    }
    /// Read immutable bytes without copying a retained source on cache hits.
    fn read_shared(&self, path: &Path) -> Result<Arc<[u8]>> {
        Ok(self.read(path)?.into())
    }
    /// Hash an inventoried regular file without requiring callers to retain its bytes.
    fn digest(&self, path: &Path) -> Result<String> {
        Ok(Sha256::digest(self.read_shared(path)?)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect())
    }
}

#[cfg(test)]
#[path = "_tests_/tree_tests.rs"]
mod tree_tests;
