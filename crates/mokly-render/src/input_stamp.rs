//! Content digests and directory membership validate cached stylesheet recipes.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_css::dependencies::DirectoryDependency;
use mokly_sidecar::vite_env::ViteEnvInput;
use mokly_source_interface::error::Result;
use mokly_source_interface::names;
use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::postcss_scan::{Scan, glob};
use crate::template_lookups::TemplateLookup;

#[derive(Clone, Default, PartialEq, Eq)]
pub(crate) struct InputStamp {
    pub(crate) vite_env: BTreeSet<ViteEnvInput>,
    pub(crate) previews: BTreeMap<PathBuf, Option<PathBuf>>,
    pub(crate) storybook_setups: BTreeMap<PathBuf, Option<PathBuf>>,
    pub(crate) memberships: BTreeMap<PathBuf, Option<BTreeSet<PathBuf>>>,
    pub(crate) templates: Vec<TemplateLookup>,
    /// The physical folder where each template import starts, as it is written, with its real path.
    pub(crate) template_starts: BTreeMap<PathBuf, PathBuf>,
    /// The folders of `template_starts` where no template import starts.
    pub(crate) passed_folders: BTreeSet<PathBuf>,
    /// The logical names of the places without a file where Serve limits the rebuilds of a new one.
    pub(crate) limited_places: BTreeSet<String>,
    pub(crate) files: BTreeMap<PathBuf, Option<String>>,
    /// Module candidates that reach no file, also through a link.
    pub(crate) absent: BTreeSet<PathBuf>,
    pub(crate) unretained: BTreeMap<PathBuf, Option<String>>,
    pub(crate) projections: BTreeMap<PathBuf, Option<Option<Node>>>,
    pub(crate) physical: BTreeMap<PathBuf, Option<Option<PathBuf>>>,
    pub(crate) assets: BTreeMap<PathBuf, Option<(Node, String)>>,
    pub(crate) identities: BTreeMap<PathBuf, Option<(Node, String)>>,
    pub(crate) directories: BTreeMap<(PathBuf, String), Option<Vec<PathBuf>>>,
}

impl InputStamp {
    pub(crate) fn file(&mut self, tree: &dyn SourceTree, path: PathBuf) {
        let hash = file_digest(tree, &path);
        self.files.insert(path, hash);
    }

    pub(crate) fn asset(&mut self, tree: &dyn SourceTree, path: PathBuf) {
        let stamp = asset_stamp(tree, &path);
        self.assets.insert(path, stamp);
    }

    pub(crate) fn identity(&mut self, tree: &dyn SourceTree, path: PathBuf) {
        let value = file_identity(tree, &path);
        self.identities.insert(path, value);
    }

    pub(crate) fn directories(
        &mut self,
        tree: &dyn SourceTree,
        root: &Path,
        directories: &[DirectoryDependency],
    ) {
        let mut scan = Scan::default();
        for directory in directories {
            let path = root.join(&directory.path);
            let files = directory_files(&mut scan, tree, &path, &directory.glob);
            self.directories
                .insert((path, directory.glob.clone()), files);
        }
    }

    /// Whether `tree` still gives the recorded value of every entry. A failed read gives
    /// `None`, so an entry that stays unreadable still matches. A link that reaches a file does not
    /// match `None`, because the tree of an installation reads no link. The check reads repository
    /// preview selections first, then repository files, files below `node_modules`, the
    /// memberships, the lookups of the template imports, the assets, the identities, and the
    /// directory scans. It stops at the first entry that differs, so the order changes only the
    /// number of reads.
    pub(crate) fn matches(&self, tree: &dyn SourceTree) -> bool {
        let Self {
            memberships,
            templates,
            files,
            absent,
            unretained,
            projections,
            physical,
            assets,
            identities,
            directories,
            previews,
            storybook_setups,
            vite_env: _,
            template_starts: _,
            passed_folders: _,
            limited_places: _,
        } = self;
        let file = |(path, digest): (&PathBuf, &Option<String>)| {
            let selected = previews.get(path).and_then(Option::as_ref).unwrap_or(path);
            let now = file_digest(tree, selected);
            now == *digest && (now.is_some() || !links_to_file(tree, selected))
        };
        let mut scan = Scan::default();
        selections_current(previews, |path| selected_file(tree, path))
            && selections_current(storybook_setups, |path| tree.directory(path))
            && files.iter().filter(|(path, _)| !dependency(path)).all(file)
            && files.iter().filter(|(path, _)| dependency(path)).all(file)
            && absent.iter().all(|path| {
                tree.project(path)
                    .is_ok_and(|node| node.is_none_or(|node| node.kind != FileKind::File))
            })
            && unretained
                .iter()
                .all(|(path, hash)| tree.digest_unretained(path).ok() == *hash)
            && projections
                .iter()
                .all(|(path, node)| tree.project(path).ok() == *node)
            && physical
                .iter()
                .all(|(path, file)| tree.physical(path).ok() == *file)
            && memberships
                .iter()
                .all(|(path, names)| membership(tree, path) == *names)
            && templates
                .iter()
                .all(|lookup| lookup.repeated(tree).as_ref() == Some(lookup))
            && assets
                .iter()
                .all(|(path, stamp)| asset_stamp(tree, path) == *stamp)
            && identities
                .iter()
                .all(|(path, value)| file_identity(tree, path) == *value)
            && directories.iter().all(|((path, pattern), found)| {
                directory_files(&mut scan, tree, path, pattern) == *found
            })
    }
}

fn selections_current(
    selections: &BTreeMap<PathBuf, Option<PathBuf>>,
    selected: impl Fn(&Path) -> Result<Option<PathBuf>>,
) -> bool {
    selections
        .iter()
        .all(|(path, expected)| selected(path).is_ok_and(|found| found == *expected))
}

fn selected_file(tree: &dyn SourceTree, path: &Path) -> Result<Option<PathBuf>> {
    let node = tree.project(path)?;
    Ok(node
        .filter(|node| node.kind == FileKind::File)
        .map(|node| node.identity))
}

/// Whether a path has a `node_modules` component. `InputStamp::matches` reads these files
/// after the other files.
fn dependency(path: &Path) -> bool {
    path.components()
        .any(|component| component.as_os_str() == "node_modules")
}

fn links_to_file(tree: &dyn SourceTree, path: &Path) -> bool {
    let linked = |node: Node| node.lexical_kind == FileKind::Symlink && node.kind == FileKind::File;
    tree.project(path)
        .is_ok_and(|node| node.is_some_and(linked))
}

fn file_digest(tree: &dyn SourceTree, path: &Path) -> Option<String> {
    tree.digest(path).ok()
}

fn asset_stamp(tree: &dyn SourceTree, path: &Path) -> Option<(Node, String)> {
    tree.project(path).ok().flatten().and_then(|node| {
        tree.digest_unretained(&node.identity)
            .ok()
            .map(|hash| (node, hash))
    })
}

fn file_identity(tree: &dyn SourceTree, path: &Path) -> Option<(Node, String)> {
    tree.project(path).ok().flatten().and_then(|node| {
        tree.file_object(path)
            .ok()
            .flatten()
            .map(|object| (node, object))
    })
}

/// The names directly in a directory, or none for a failed read.
pub(crate) fn membership(tree: &dyn SourceTree, path: &Path) -> Option<BTreeSet<PathBuf>> {
    let names = names::files(tree, path).ok()?;
    Some(names.into_iter().map(PathBuf::from).collect())
}

/// The files below `path` that match a retained directory dependency glob.
fn directory_files(
    scan: &mut Scan,
    tree: &dyn SourceTree,
    path: &Path,
    pattern: &str,
) -> Option<Vec<PathBuf>> {
    scan.matching_files(tree, path, pattern, &|| {
        Ok(glob(pattern).expect("retained PostCSS directory globs passed dependency validation"))
    })
    .ok()
    .map(|files| files.to_vec())
}

#[cfg(test)]
#[path = "_tests_/asset_stamp_tests.rs"]
mod asset_stamp_tests;

#[cfg(test)]
#[path = "_tests_/stamp_membership_tests.rs"]
mod stamp_membership_tests;

#[cfg(test)]
#[path = "_tests_/stamp_match_tests.rs"]
mod stamp_match_tests;

#[cfg(test)]
#[path = "_tests_/stamp_reference.rs"]
mod stamp_reference;
