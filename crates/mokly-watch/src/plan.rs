//! Required paths take precedence over broad root traversal and user rules.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::Duration;

use globset::GlobSet;
use mokly_catalogue::config_types::WatchAction;
use mokly_catalogue::discovery::SourceKind;

use crate::event::{Action, Event, Kind};
use crate::pattern;
use crate::resolution_inputs::Admission;

mod setup;

/// Resolved watch inputs and precomputed ancestor lookup for one catalogue state.
#[derive(Clone)]
pub struct Plan {
    /// Repository identity used by rules and diagnostics.
    pub repository: PathBuf,
    /// Debounce interval from validated configuration.
    pub debounce: Duration,
    /// Exact required inputs and their package-owned actions.
    pub exact: HashMap<PathBuf, Action>,
    /// Required ancestors and the strongest action of their descendants.
    pub ancestors: HashMap<PathBuf, Action>,
    /// Effective recursive roots, including empty PostCSS directories.
    pub roots: BTreeSet<PathBuf>,
    pub(crate) dependency_roots: BTreeMap<PathBuf, PathBuf>,
    /// Directories whose file names can change a resolution, with their recorded names.
    pub resolution_directories: BTreeMap<PathBuf, BTreeSet<String>>,
    /// Files that end the way to a folder.
    blocked: BTreeSet<PathBuf>,
    root_index: HashSet<PathBuf>,
    waypoints: HashSet<PathBuf>,
    /// Each root and each folder above one, with the strongest action of these roots.
    movable: HashMap<PathBuf, Action>,
    /// The PostCSS directories. The repository admits every other root.
    open_roots: BTreeSet<PathBuf>,
    source_roots: Vec<(PathBuf, GlobSet, bool)>,
    directories: Vec<(PathBuf, GlobSet)>,
    rules: Vec<(WatchAction, GlobSet)>,
    output: PathBuf,
}

impl Plan {
    /// Resolution files and direct file membership of modules and stylesheets extend exact
    /// observation only. Each input retains only its own admitting dependency folder. One
    /// operation on a membership directory or its ancestor can replace every name in it. The
    /// first names of a directory stay, so a later listing cannot hide a change after them.
    pub fn resolution(
        &mut self,
        files: &BTreeSet<String>,
        directories: &BTreeMap<String, BTreeSet<String>>,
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
        for file in files {
            if let Some((path, root)) = admission.admit(file) {
                self.required(path.clone(), Action::Rebuild);
                self.dependency_roots.extend(root.map(|root| (path, root)));
            }
        }
        for (directory, names) in directories {
            if let Some((path, root)) = admission.admit(directory) {
                self.strengthen(path.ancestors(), Action::Rebuild);
                self.resolution_directories
                    .entry(path.clone())
                    .or_insert_with(|| names.clone());
                self.dependency_roots.extend(root.map(|root| (path, root)));
            }
        }
    }

    /// Newly rendered closures become observable before the background pass completes.
    pub fn resources(&mut self, paths: &BTreeSet<String>) {
        for path in paths {
            self.required(self.repository.join(path), Action::Reload);
        }
    }

    /// Watch the place of each of `files`, which block the way to a folder. No event there has an
    /// action of its own, because a write of the file repairs nothing.
    pub fn block(&mut self, files: &BTreeSet<PathBuf>) {
        for file in files {
            self.roots.insert(file.clone());
            self.root_index.insert(file.clone());
            self.waypoints.extend(file.ancestors().map(Path::to_owned));
        }
        self.blocked.extend(files.iter().cloned());
    }

    /// The blocking files that `event` can have replaced, by itself or with a folder above.
    pub fn replaced(&self, event: &Event) -> impl Iterator<Item = &Path> {
        let entry = matches!(event.kind, Kind::Directory | Kind::Membership);
        let blocked = self.blocked.iter().filter(move |_| entry);
        let top = event.path.clone();
        blocked
            .filter(move |file| file.starts_with(&top))
            .map(PathBuf::as_path)
    }

    /// Keep the active generation's required paths attached until candidate adoption.
    pub fn extend_required(&mut self, previous: &Self) {
        for (path, action) in &previous.exact {
            self.required(path.clone(), *action);
        }
        for (path, root) in &previous.dependency_roots {
            self.dependency_roots
                .entry(path.clone())
                .or_insert_with(|| root.clone());
        }
        for (path, names) in &previous.resolution_directories {
            self.resolution_directories
                .entry(path.clone())
                .or_insert_with(|| names.clone());
        }
    }

    fn required(&mut self, path: PathBuf, action: Action) {
        self.strengthen(path.ancestors().skip(1), action);
        self.exact
            .entry(path)
            .and_modify(|old| *old = (*old).max(action))
            .or_insert(action);
    }

    /// Give each directory `action`, unless one of its other inputs needs a stronger one.
    fn strengthen<'p>(&mut self, directories: impl Iterator<Item = &'p Path>, action: Action) {
        strengthen(&mut self.ancestors, directories, action);
    }

    /// Whether an event at `path` belongs to a pruned directory. Exact files, their ancestors,
    /// and root waypoints always survive.
    pub fn denied(&self, path: &Path, directory: bool) -> bool {
        !self.exact.contains_key(path)
            && !self.ancestors.contains_key(path)
            && self.pruned(path, directory)
    }

    /// Whether broad traversal leaves `path` out, also when an exact input lies below it.
    pub(crate) fn pruned(&self, path: &Path, directory: bool) -> bool {
        if self.waypoints.contains(path) {
            return false;
        }
        if path.starts_with(&self.output)
            || path.starts_with(self.repository.join(".mokly-export-reservations"))
        {
            return true;
        }
        let root = path
            .ancestors()
            .find(|ancestor| self.root_index.contains(*ancestor))
            .unwrap_or(&self.repository);
        let Ok(suffix) = path.strip_prefix(root) else {
            return true;
        };
        let parts: Vec<_> = suffix.iter().collect();
        parts.iter().enumerate().any(|(index, part)| {
            (directory || index + 1 < parts.len()) && pattern::denied(&part.to_string_lossy())
        })
    }

    /// Whether `path` is a required path or an ancestor of one. The other paths that `classify`
    /// accepts only match a source root, a lookup directory, or a rule.
    pub fn requires(&self, path: &Path) -> bool {
        self.exact.contains_key(path) || self.ancestors.contains_key(path)
    }

    /// Classify a descriptor after the native adapter resolves raw renames.
    pub fn classify(&self, event: &Event) -> Option<Action> {
        if let Some(action) = self.exact.get(&event.path) {
            return Some(*action);
        }
        if let Some(action) = self.ancestors.get(&event.path) {
            return Some(*action);
        }
        if let Some(names) = event
            .path
            .parent()
            .and_then(|path| self.resolution_directories.get(path))
            && (event.kind == Kind::Membership
                || (event.kind == Kind::File
                    && event
                        .path
                        .file_name()
                        .and_then(|name| name.to_str())
                        .is_none_or(|name| !names.contains(name))))
        {
            return Some(Action::Rebuild);
        }
        if self.denied(&event.path, event.kind == Kind::Directory) {
            return None;
        }
        for (root, globs, stories_only) in &self.source_roots {
            if let Ok(suffix) = event.path.strip_prefix(root)
                && (event.kind == Kind::Directory
                    || suffix
                        .file_name()
                        .is_some_and(|name| name == "_folder.json")
                    || ((!stories_only
                        || SourceKind::from_path(&suffix.to_string_lossy())
                            == SourceKind::Stories)
                        && globs.is_match(suffix)))
            {
                return Some(Action::Rebuild);
            }
        }
        for (root, globs) in &self.directories {
            if let Ok(suffix) = event.path.strip_prefix(root)
                && (event.kind == Kind::Directory || globs.is_match(suffix))
            {
                return Some(Action::Rebuild);
            }
        }
        let suffix = event.path.strip_prefix(&self.repository).ok()?;
        for (action, globs) in &self.rules {
            if globs.is_match(suffix) {
                return match action {
                    WatchAction::Ignore => None,
                    WatchAction::Rebuild => Some(Action::Rebuild),
                    WatchAction::Reload => Some(Action::Reload),
                };
            }
        }
        None
    }

    /// Whether `root` can have its real directory at `identity`. A PostCSS directory can lie in a
    /// linked package outside the repository.
    pub(crate) fn admits(&self, root: &Path, identity: &Path) -> bool {
        identity.starts_with(&self.repository) || self.open_roots.contains(root)
    }

    /// The action of a folder that was made, removed, or renamed at a root or above one. It can be
    /// stronger than the one of `classify`, because the platform names only the highest folder of
    /// a move. A new mode or time of the folder changes no root.
    pub fn moved(&self, event: &Event) -> Option<Action> {
        matches!(event.kind, Kind::Directory | Kind::Membership)
            .then(|| self.movable.get(&event.path).copied())
            .flatten()
    }

    /// Required files in a directory that the scan of a root enters need no target of their own.
    pub fn targets(&self) -> BTreeSet<PathBuf> {
        let mut targets = self.roots.clone();
        targets.extend(self.resolution_directories.keys().cloned());
        let mut scanned = HashMap::new();
        for path in self.exact.keys() {
            if !path
                .parent()
                .is_some_and(|directory| self.scanned(directory, &mut scanned))
            {
                targets.insert(path.clone());
            }
        }
        targets
    }

    /// Whether a root or a required path puts a watch on `directory`, or can put one there.
    pub fn covers(&self, directory: &Path) -> bool {
        self.ancestors.contains_key(directory) || self.scanned(directory, &mut HashMap::new())
    }

    /// Whether the scan of a root enters `directory`. `known` keeps each answer.
    fn scanned<'p>(&self, directory: &'p Path, known: &mut HashMap<&'p Path, bool>) -> bool {
        if let Some(scanned) = known.get(directory) {
            return *scanned;
        }
        let scanned = (self.roots.contains(directory)
            || directory
                .parent()
                .is_some_and(|parent| self.scanned(parent, known)))
            && !self.pruned(directory, true);
        known.insert(directory, scanned);
        scanned
    }
}

fn strengthen<'p>(
    actions: &mut HashMap<PathBuf, Action>,
    directories: impl Iterator<Item = &'p Path>,
    action: Action,
) {
    for directory in directories {
        actions
            .entry(directory.to_owned())
            .and_modify(|old| *old = (*old).max(action))
            .or_insert(action);
    }
}
