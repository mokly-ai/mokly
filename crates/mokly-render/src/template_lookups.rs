//! Repeat the lookup of a template import in a source tree.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::template_imports::{
    TemplateFolder, TemplatePattern, skipped_folder, unwatched_folder,
};
use mokly_sidecar::compiled::{CompiledGeneration, TemplateImport};
use mokly_sidecar::failed_lookups::{FailedLookups, LIMITED};
use mokly_sidecar::results;
use mokly_source_interface::error::{Result, SourceError};
use mokly_source_interface::tree::{Child, FileKind, SourceTree};

use crate::input_stamp::InputStamp;
use crate::runtime::Runtime;
use crate::watch_candidate::optional;

/// One recorded lookup, with the files that the bundle holds.
#[derive(Clone, PartialEq, Eq)]
pub(crate) struct TemplateLookup {
    /// The logical name of the folder where the lookup starts.
    pub(crate) name: String,
    pub(crate) directory: PathBuf,
    pattern: Arc<TemplatePattern>,
    files: BTreeSet<String>,
    /// The physical path of each of the files that is a link, with the real path that it leads to.
    links: BTreeMap<PathBuf, PathBuf>,
}

impl TemplateLookup {
    pub(crate) fn new(import: &TemplateImport, repository: &Path) -> Self {
        let links = import.links.iter();
        Self {
            links: links
                .map(|(link, target)| (link.into(), target.into()))
                .collect(),
            name: import.name.clone(),
            directory: repository.join(&import.name),
            pattern: Arc::new(TemplatePattern::new(&import.expression, import.nested)),
            files: import.files.iter().cloned().collect(),
        }
    }

    /// The same lookup with the files that it matches in `tree`, or none for a stopped read. The
    /// links stay, because only the disk gives their real paths.
    pub(crate) fn repeated(&self, tree: &dyn SourceTree) -> Option<Self> {
        let mut files = BTreeSet::new();
        let read = |below: &str, children: &[Child]| {
            for child in children.iter().filter(|child| !folder(child)) {
                let path = format!("{below}{}", child.name);
                if self.pattern.takes(&path)
                    && (child.kind != FileKind::Symlink
                        || reaches_file(tree, &self.directory.join(&path))?)
                {
                    files.insert(path);
                }
            }
            Ok(())
        };
        self.visit(tree, &self.directory, skipped_folder, read)
            .ok()?;
        Some(Self {
            files,
            ..self.clone()
        })
    }

    /// Each folder that the lookup reads from `start`, for the watch of Serve. The files are those
    /// of the bundle, so a file that appeared after it counts as new. A folder that is
    /// gone has no entries, so its return counts too.
    pub(crate) fn folders(
        &self,
        tree: &dyn SourceTree,
        start: &Path,
    ) -> Result<Vec<TemplateFolder>> {
        let mut found = Vec::new();
        let mut files: BTreeMap<&str, BTreeSet<String>> = BTreeMap::new();
        for file in &self.files {
            let (below, name) = file.split_at(file.rfind('/').map_or(0, |slash| slash + 1));
            files.entry(below).or_default().insert(name.into());
        }
        self.visit(tree, start, unwatched_folder, |below, children| {
            let children = children.iter().filter(|child| folder(child));
            let children = children.filter(|child| self.pattern.nested() && !unwatched(child));
            found.push(TemplateFolder {
                start: start.into(),
                below: below.into(),
                pattern: self.pattern.clone(),
                files: files.remove(below).unwrap_or_default(),
                folders: children.map(|child| child.name.clone()).collect(),
            });
            Ok(())
        })?;
        Ok(found)
    }

    /// Bytes that a retained stamp charges for the lookup.
    pub(crate) fn retained_bytes(&self) -> usize {
        size_of::<Self>()
            + self.name.capacity()
            + self.directory.capacity()
            + self.pattern.retained_bytes()
            + self
                .files
                .iter()
                .map(|file| size_of_val(file) + file.capacity())
                .sum::<usize>()
            + self
                .links
                .iter()
                .map(|(path, real)| 2 * size_of_val(path) + path.capacity() + real.capacity())
                .sum::<usize>()
    }

    /// Give each folder that the lookup reads and its children to `read`. A folder that is gone has
    /// no children, so its return counts. As for esbuild, a folder that cannot be read has none.
    fn visit(
        &self,
        tree: &dyn SourceTree,
        start: &Path,
        skipped: fn(&str) -> bool,
        mut read: impl FnMut(&str, &[Child]) -> Result<()>,
    ) -> Result<()> {
        let mut pending = vec![String::new()];
        while let Some(below) = pending.pop() {
            let children = match tree.children(&start.join(&below)) {
                Ok(children) => children,
                Err(error @ SourceError::Cancelled { .. }) => return Err(error),
                Err(error) if below.is_empty() || error.is_vanished() => Vec::new(),
                Err(_) => continue,
            };
            read(&below, &children)?;
            if self.pattern.nested() {
                let folders = children.iter().filter(|child| folder(child));
                let folders = folders.filter(|child| !skipped(&child.name));
                pending.extend(folders.map(|child| format!("{below}{}/", child.name)));
            }
        }
        Ok(())
    }
}

impl Runtime {
    /// Whether each template import of a stamp still starts in the recorded folder, and whether each
    /// link that it matches still leads to the recorded file.
    pub(crate) fn templates_lead_current(&self, stamp: &InputStamp) -> bool {
        let reader = self.physical_inputs.as_ref();
        let mut ways = stamp.template_ways();
        ways.all(|(path, real)| reader.leads_to(path, real).unwrap_or(false))
    }
}

impl InputStamp {
    /// Take the written start folders of `compiled`, with those of the passed package copies.
    pub(crate) fn template_starts(&mut self, compiled: &CompiledGeneration) {
        let starts = compiled.template_starts.iter();
        self.template_starts = starts
            .map(|(path, real)| (path.into(), real.into()))
            .collect();
        self.passed_folders = compiled.passed_folders.iter().map(PathBuf::from).collect();
        self.limited_places.clone_from(&compiled.limited_places);
    }

    /// The limited places, as the lookups of a failure name them.
    pub(crate) fn limited(&self) -> FailedLookups {
        let limited = self.limited_places.iter();
        limited
            .map(|name| (name.clone(), Some(LIMITED.into())))
            .collect()
    }

    /// Each written start folder, and each link that a template import matches, with its real path.
    pub(crate) fn template_ways(&self) -> impl Iterator<Item = (&PathBuf, &PathBuf)> {
        let links = self.templates.iter().flat_map(|lookup| &lookup.links);
        self.template_starts.iter().chain(links)
    }
}

/// A checkout holds a submodule as a folder.
fn folder(child: &Child) -> bool {
    matches!(child.kind, FileKind::Directory | FileKind::Submodule)
}

fn unwatched(child: &Child) -> bool {
    unwatched_folder(&child.name)
}

/// esbuild takes each entry that is no folder as a file.
fn reaches_file(tree: &dyn SourceTree, link: &Path) -> Result<bool> {
    let node = optional(tree.project(link))?.flatten();
    Ok(node.is_some_and(|node| node.kind != FileKind::Directory))
}

/// The names by which the template imports of each module reach a file through a link.
pub(crate) fn linked_names(modules: &[results::Module]) -> BTreeMap<String, Vec<(String, String)>> {
    let linked = modules
        .iter()
        .filter_map(|module| Some((module.path.clone(), module.linked_names.clone()?)));
    linked.collect()
}

#[cfg(test)]
#[path = "_tests_/template_lookups_tests.rs"]
mod template_lookups_tests;
