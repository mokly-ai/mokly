//! The folders of template imports, where a new match changes the bundle.

use std::collections::BTreeMap;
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

    /// Whether the entries of `directory` itself are an input.
    pub(crate) fn lists(&self, directory: &Path) -> bool {
        self.resolution_directories.contains_key(directory)
            || self.template_folders.contains_key(directory)
    }

    /// Whether only a template import needs the target `path`. Serve goes on without its watch.
    pub(crate) fn only_lookup(&self, path: &Path) -> bool {
        self.template_folders.contains_key(path)
            && !self.resolution_directories.contains_key(path)
            && !self.exact.contains_key(path)
            && !self.roots.contains(path)
    }

    /// The folders of the template imports with their lookups.
    pub fn template_folders(&self) -> &BTreeMap<PathBuf, Vec<TemplateFolder>> {
        &self.template_folders
    }

    /// Whether `path` is a folder of a template import or lies above one.
    pub fn leads_to_template(&self, path: &Path) -> bool {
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

    /// The first folder of a lookup that can match other files after `event`. `entry` gives what is
    /// at a path now, so an entry of the last bundle that a plugin writes again changes nothing. A
    /// folder of a lookup that appears can hold any files.
    pub fn matched_anew(&self, event: &Event, entry: impl Fn(&Path) -> Entry) -> Option<&Path> {
        let path = event.path.as_path();
        let beside = path
            .parent()
            .and_then(|folder| self.template_folders.get(folder));
        let mut below = self.template_folders.range(path.to_owned()..);
        let below = below.next().filter(|(folder, _)| folder.starts_with(path));
        if beside.is_none() && below.is_none() || self.generated(path) {
            return None;
        }
        let now = entry(path);
        let name = path.file_name().and_then(|name| name.to_str());
        let beside = beside.zip(name).and_then(|(lookups, name)| {
            let mut lookups = lookups.iter();
            lookups.find(|lookup| lookup.differs(name, now.file, now.folder))
        });
        let appeared = matches!(event.kind, Kind::Directory | Kind::Membership) && now.folder;
        let below = below.filter(|_| appeared);
        let lookup = beside.or_else(|| below.and_then(|(_, lookups)| lookups.first()));
        lookup.map(|lookup| lookup.start.as_path())
    }
}
