//! One delivery projects many files of a few directories, so one listing of a directory
//! answers for each of its later children that is no link.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::error::Result;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree};

/// The real path of a directory and the kinds of its children.
struct Listing {
    identity: PathBuf,
    children: BTreeMap<String, FileKind>,
}

/// A directory of which one child is asked for gets no listing, because a listing can hold
/// many unrelated entries.
enum Directory {
    AskedOnce,
    Listed(Option<Arc<Listing>>),
}

/// Projections of `source` that hold for one delivery only.
pub(crate) struct ListedProjections {
    source: Arc<dyn SourceTree>,
    bounds: BTreeSet<PathBuf>,
    nodes: Mutex<BTreeMap<PathBuf, Option<Node>>>,
    directories: Mutex<BTreeMap<PathBuf, Directory>>,
}

impl ListedProjections {
    /// Only directories inside `bounds` get a listing. The parent of an installation is
    /// outside, and it can hold any number of unrelated entries.
    pub(crate) fn new(
        source: Arc<dyn SourceTree>,
        bounds: impl IntoIterator<Item = PathBuf>,
    ) -> Self {
        let bounds = bounds
            .into_iter()
            .flat_map(|bound| {
                let identity = source.project(&bound).ok().flatten();
                [Some(bound), identity.map(|node| node.identity)]
            })
            .flatten()
            .collect();
        Self {
            source,
            bounds,
            nodes: Mutex::default(),
            directories: Mutex::default(),
        }
    }

    /// A directory that cannot be projected or listed gives no listing.
    fn listing(&self, directory: &Path) -> Option<Arc<Listing>> {
        let mut directories = self
            .directories
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        match directories.get(directory) {
            Some(Directory::Listed(listing)) => listing.clone(),
            Some(Directory::AskedOnce) => {
                let listing = self.list(directory).map(Arc::new);
                directories.insert(directory.into(), Directory::Listed(listing.clone()));
                listing
            }
            None => {
                directories.insert(directory.into(), Directory::AskedOnce);
                None
            }
        }
    }

    fn list(&self, directory: &Path) -> Option<Listing> {
        let identity = self.source.project(directory).ok()??.identity;
        let children = self.source.children(&identity).ok()?;
        Some(Listing {
            identity,
            children: children
                .into_iter()
                .map(|child| (child.name, child.kind))
                .collect(),
        })
    }

    fn listed(&self, path: &Path) -> Option<Node> {
        let name = path.file_name()?.to_str()?;
        let directory = path.parent()?;
        if !self.bounds.iter().any(|bound| directory.starts_with(bound)) {
            return None;
        }
        let listing = self.listing(directory)?;
        let kind = *listing.children.get(name)?;
        match kind {
            FileKind::File | FileKind::Directory => Some(Node {
                identity: listing.identity.join(name),
                lexical_kind: kind,
                kind,
            }),
            _ => None,
        }
    }
}

impl SourceTree for ListedProjections {
    fn link(&self, path: &Path) -> Result<Option<PathBuf>> {
        self.source.link(path)
    }
    fn project(&self, path: &Path) -> Result<Option<Node>> {
        let mut nodes = self.nodes.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(node) = nodes.get(path) {
            return Ok(node.clone());
        }
        let node = match self.listed(path) {
            Some(node) => Some(node),
            None => self.source.project(path)?,
        };
        nodes.insert(path.into(), node.clone());
        Ok(node)
    }
    fn children(&self, path: &Path) -> Result<Vec<Child>> {
        self.source.children(path)
    }
    fn non_native_paths(&self, path: &Path) -> Result<Vec<String>> {
        self.source.non_native_paths(path)
    }
    fn read(&self, path: &Path) -> Result<Vec<u8>> {
        self.source.read(path)
    }
}

#[cfg(test)]
#[path = "_tests_/listed_projections_tests.rs"]
mod listed_projections_tests;
