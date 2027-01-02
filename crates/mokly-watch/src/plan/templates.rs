//! The folders of template imports, where a new match changes the bundle.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::template_imports::TemplateFolder;

use crate::event::{Event, Kind};
use crate::resolution_inputs::Admission;

use super::Plan;

/// What is at a path now.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Entry {
    /// A file, or a link that reaches one.
    pub file: bool,
    /// A folder, and no link to one.
    pub folder: bool,
}

impl Plan {
    /// Watch the folders that the template imports read. The folder of each dependency admits it,
    /// as for `resolution`.
    pub fn templates(
        &mut self,
        folders: &BTreeMap<String, Vec<TemplateFolder>>,
        roots: &BTreeMap<String, PathBuf>,
        cache: Option<&Path>,
        namespace: Option<&Path>,
    ) {
        let repository = self.repository.clone();
        let admission = Admission {
            repository: &repository,
            roots,
            cache,
            namespace,
        };
        for (folder, lookups) in folders {
            if let Some((path, root)) = admission.admit(folder)
                && !self.generated(&path)
            {
                self.dependency_roots
                    .extend(root.map(|root| (path.clone(), root)));
                self.template_folders.insert(path, lookups.clone());
            }
        }
    }

    /// Keep the folders and the links of `previous` beside those of this plan.
    pub(super) fn keep_templates(&mut self, previous: &Self) {
        for (path, folders) in &previous.template_folders {
            self.template_folders
                .entry(path.clone())
                .or_insert_with(|| folders.clone());
        }
        self.keep_ways(previous);
    }

    /// Whether a template import needs a watch.
    pub fn has_templates(&self) -> bool {
        !self.template_folders.is_empty() || self.template_places().next().is_some()
    }

    /// This plan without the watches that only template imports need.
    pub fn without_templates(&self) -> Self {
        Self {
            template_folders: BTreeMap::new(),
            template_ways: BTreeMap::new(),
            ..self.clone()
        }
    }

    /// Whether the entries of `directory` itself are an input.
    pub(crate) fn lists(&self, directory: &Path) -> bool {
        self.resolution_directories.contains_key(directory)
            || self.template_folders.contains_key(directory)
    }

    /// Whether Serve goes on without a watch of `directory`, which it asks for the target `path`.
    /// Only a template import reads the entries of the target or follows a link there, and a file
    /// there needs its parent.
    pub(crate) fn spares(&self, path: &Path, directory: &Path) -> bool {
        // A plan can have thousands of files, and the last check reads each way.
        (directory == path || !self.exact.contains_key(path))
            && !self.resolution_directories.contains_key(path)
            && (self.template_folders.contains_key(path)
                || self.template_places().any(|at| at == path))
    }

    /// The folders of the template imports with their lookups.
    pub fn template_folders(&self) -> &BTreeMap<PathBuf, Vec<TemplateFolder>> {
        &self.template_folders
    }

    /// Whether `path` is a folder of a template import, a link to one, or lies above these.
    pub fn leads_to_template(&self, path: &Path) -> bool {
        if self.template_places().any(|place| place.starts_with(path)) {
            return true;
        }
        let mut below = self.template_folders.range(path.to_owned()..);
        below
            .next()
            .is_some_and(|(folder, _)| folder.starts_with(path))
    }

    /// Whether only a template import puts a watch on `directory`. A file there that no lookup
    /// matches is no input.
    pub fn only_template(&self, directory: &Path) -> bool {
        self.leads_to_template(directory) && !self.attends(directory)
    }

    /// The first folder of each lookup that can match other files after `event`. `entry` gives
    /// what is at a path now, so an entry of the last bundle that a plugin writes again changes
    /// nothing. A folder of a lookup that comes, goes, or becomes a link can change any match.
    pub fn matched_anew(&self, event: &Event, entry: impl Fn(&Path) -> Entry) -> BTreeSet<&Path> {
        let path = event.path.as_path();
        let mut starts = BTreeSet::new();
        if self.generated(path) {
            return starts;
        }
        let beside = path
            .parent()
            .and_then(|folder| self.template_folders.get(folder));
        if let Some((lookups, name)) = beside.zip(path.file_name().and_then(|name| name.to_str())) {
            let now = entry(path);
            let differs = |lookup: &&TemplateFolder| lookup.differs(name, now.file, now.folder);
            starts.extend(
                lookups
                    .iter()
                    .filter(differs)
                    .map(|lookup| lookup.start.as_path()),
            );
        }
        if matches!(event.kind, Kind::Directory | Kind::Membership) {
            let below = self.template_folders.range(path.to_owned()..);
            let below = below.take_while(|(folder, _)| folder.starts_with(path));
            starts.extend(
                below
                    .flat_map(|(_, lookups)| lookups)
                    .map(|lookup| lookup.start.as_path()),
            );
        }
        starts
    }
}
