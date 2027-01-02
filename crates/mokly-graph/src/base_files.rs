//! The files of a base, which prove a render that loaded repository files behind its key.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::SourceTree;

use crate::cache::Artifact;
use crate::key::NodeKey;
use crate::resource_digests;

/// What the files of a base say about the repository files that a render loaded.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum LoadProof {
    /// The base holds the same bytes for each file.
    Equal,
    /// The base holds other bytes for a file, and lacks none.
    Changed,
    /// The base lacks a file, such as a build that Git ignores.
    Absent,
}

/// The source files of one base, each hashed once.
pub struct BaseFiles {
    tree: Arc<dyn SourceTree>,
    root: PathBuf,
    base: Option<u64>,
    digests: Mutex<BTreeMap<String, Option<String>>>,
}

impl BaseFiles {
    /// Read the files of the repository at `root` from the tree of a base. When a document key
    /// can miss a file that its render loads, `base` numbers this base, so that another base
    /// never reads its renders.
    pub fn new(tree: Arc<dyn SourceTree>, root: PathBuf, base: Option<u64>) -> Self {
        Self {
            tree,
            root,
            base,
            digests: Mutex::default(),
        }
    }

    /// The cache entry that keeps a render of this base.
    pub(crate) fn entry(&self, key: &NodeKey) -> NodeKey {
        let NodeKey(name) = stored_entry(key);
        NodeKey(match self.base {
            Some(base) => format!("{name}:{base}"),
            None => name,
        })
    }

    pub(crate) fn prove(&self, render: &Artifact) -> LoadProof {
        let mut proof = LoadProof::Equal;
        for (file, loaded) in repository_loads(render) {
            match self.digest(file) {
                Some(digest) if digest == *loaded => {}
                Some(_) => proof = LoadProof::Changed,
                None => return LoadProof::Absent,
            }
        }
        proof
    }

    fn digest(&self, file: &str) -> Option<String> {
        let mut digests = self
            .digests
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(digest) = digests.get(file) {
            return digest.clone();
        }
        let digest = resource_digests::confined(self.tree.as_ref(), &self.root, file);
        digests.insert(file.into(), digest.clone());
        digest
    }
}

/// The name of a base render in the render store, which outlives the numbers. The store takes no
/// render of a Vite compilation. The marker cannot occur in an ordinary hexadecimal key.
pub(crate) fn stored_entry(key: &NodeKey) -> NodeKey {
    NodeKey(format!("base:{}", key.0))
}

/// Whether the base had other code, or none, for a file that the head render loaded. `own` holds the
/// loads of a failed render of the base, which gives a file that it got no equal code for without a
/// digest.
pub(crate) fn replaces<'a>(
    own: impl IntoIterator<Item = (&'a String, &'a String)>,
    head: &Artifact,
) -> bool {
    let loaded: BTreeMap<_, _> = repository_loads(head).collect();
    own.into_iter()
        .any(|(file, digest)| loaded.get(file).is_some_and(|head| *head != digest))
}

pub(crate) fn repository_loads(render: &Artifact) -> impl Iterator<Item = (&String, &String)> {
    let document = render.document.iter().map(|view| &view.repository_loads);
    let fragment = render.fragment.iter().map(|view| &view.repository_loads);
    document.chain(fragment).flatten()
}

#[cfg(test)]
#[path = "_tests_/base_files_tests.rs"]
pub(crate) mod base_files_tests;
