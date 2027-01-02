//! A page can show a value that a module of `NODE_OPTIONS` sets. So the files of the repository among
//! these modules are an input of each render of their side.

use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::hash::{BuildHasher, RandomState};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, OnceLock, PoisonError};
use std::{env, fs};

use mokly_model::material::digest;
use serde_json::{Value, json};

use crate::base_preloads::PreloadAnswer;
use crate::node_options::{NodeOptions, is_absolute};
use crate::pool_options::Launch;
use crate::process_factory::NodeFactory;

/// The modules for each source root, from one lookup before its first process starts.
pub(super) type KnownPreloads = BTreeMap<PathBuf, Arc<OnceLock<Option<Arc<Preloads>>>>>;

pub(super) struct Preloads {
    pub(super) installation: PathBuf,
    pub(super) options: NodeOptions,
    pub(super) answers: Vec<PreloadAnswer>,
    root: PathBuf,
    /// The key of the files as they were before the first process of the root.
    first: Option<String>,
    /// A value that no other run has.
    run: u64,
}

impl NodeFactory {
    /// The key of the repository files that Node loads for `NODE_OPTIONS` before a process in
    /// `launch.repository`, or `None` when each module comes from a package.
    pub(super) fn repository_preloads(&self, launch: &Launch) -> Option<String> {
        let root = dunce::canonicalize(&launch.repository).ok()?;
        let node = Self::node(launch).ok()?;
        let known = self.known_preloads(&node, &launch.entry, &root)?;
        known.current_key()
    }

    /// What the modules of `NODE_OPTIONS` give for a source root, or `None` when Mokly knows without
    /// Node that no name of them gives a file of the repository or needs another address.
    pub(super) fn known_preloads(
        &self,
        node: &Path,
        entry: &Path,
        root: &Path,
    ) -> Option<Arc<Preloads>> {
        let known = {
            let mut roots = self.preloads.lock().unwrap_or_else(PoisonError::into_inner);
            Arc::clone(roots.entry(root.into()).or_default())
        };
        let find = || {
            let installation = dunce::canonicalize(self.installation.as_deref()?).ok()?;
            let options = NodeOptions::parse(env::var("NODE_OPTIONS").ok()?)?;
            let known = |name: &str| {
                installed(&installation, name) && (installation == root || is_absolute(name))
            };
            if (options.preloads.iter()).all(|preload| known(&preload.name)) {
                return None;
            }
            let answers = self.preload_answers(&options, &installation, node, entry, root)?;
            let preloads = Preloads::new(installation, options, answers, root.into());
            Some(Arc::new(preloads))
        };
        known.get_or_init(find).clone()
    }
}

impl Preloads {
    fn new(
        installation: PathBuf,
        options: NodeOptions,
        answers: Vec<PreloadAnswer>,
        root: PathBuf,
    ) -> Self {
        let mut preloads = Self {
            installation,
            options,
            answers,
            root,
            first: None,
            run: RandomState::new().hash_one(0),
        };
        preloads.first = preloads.key();
        preloads
    }

    /// A process loads a file once. After an edit, nobody knows which bytes a render saw, so no
    /// other run can use it.
    fn current_key(&self) -> Option<String> {
        let first = self.first.clone()?;
        if self.key().as_ref() == Some(&first) {
            return Some(first);
        }
        Some(digest(format!("{first}{}", self.run).as_bytes()))
    }

    /// The order, the lookup, the path, and the bytes of the files, or `None` without a file.
    fn key(&self) -> Option<String> {
        let files: Vec<Value> = (self.options.preloads.iter().zip(&self.answers))
            .filter_map(|(preload, answer)| {
                let file = answer.file.as_deref()?;
                let path = file.strip_prefix(&self.root).unwrap_or(file);
                // Node loads a file again for each query of its address.
                let query = preload.name.split_once('?').map(|(_, query)| query);
                let bytes = fs::read(file).ok().map(|bytes| digest(&bytes));
                Some(json!([preload.kind, path, query, bytes]))
            })
            .collect();
        (!files.is_empty()).then(|| digest(Value::from(files).to_string().as_bytes()))
    }
}

/// Whether a name certainly gives no file of the repository. Most projects name only tools, and
/// this answers without a Node process.
fn installed(installation: &Path, name: &str) -> bool {
    let outside = |path: &Path| {
        dunce::canonicalize(path).is_ok_and(|file| {
            let own = file.strip_prefix(installation);
            let packages = Component::Normal("node_modules".as_ref());
            // Yarn names the map of the packages, which is a part of the installation.
            let map = file.file_name().is_some_and(is_package_map);
            map || own.map_or(true, |own| own.components().any(|part| part == packages))
        })
    };
    if let Some(path) = address_path(name) {
        return outside(path);
    }
    if is_absolute(name) || name.starts_with('.') {
        return outside(&installation.join(name));
    }
    let segments = if name.starts_with('@') { 2 } else { 1 };
    let package: Vec<_> = name.split('/').take(segments).collect();
    let package = package.join("/");
    // A package can also name itself.
    let manifest = installation
        .ancestors()
        .find_map(|folder| fs::read(folder.join("package.json")).ok());
    let manifest: Option<Value> = manifest.and_then(|bytes| serde_json::from_slice(&bytes).ok());
    if manifest.is_some_and(|manifest| manifest["name"] == *package) {
        return false;
    }
    installation
        .ancestors()
        .map(|folder| folder.join("node_modules").join(&package))
        .find(|folder| folder.exists())
        .is_some_and(|folder| outside(&folder))
}

/// The path of a `file:` address without a query or an escape, which most addresses are.
fn address_path(name: &str) -> Option<&Path> {
    let path = name.strip_prefix("file://")?;
    let path = if cfg!(windows) {
        path.strip_prefix('/')?
    } else {
        path
    };
    (!path.contains(['%', '?', '#'])).then_some(Path::new(path))
}

fn is_package_map(name: &OsStr) -> bool {
    name.to_str().is_some_and(|name| name.starts_with(".pnp."))
}

#[cfg(test)]
#[path = "_tests_/preload_digest_tests.rs"]
mod preload_digest_tests;
