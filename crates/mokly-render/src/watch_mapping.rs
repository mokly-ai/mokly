//! Captured logical inputs become exact physical watch paths on the selected side.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::config::relative;
use mokly_css::error::InternalError;
use mokly_css::watch_inputs::WatchInputs;
use mokly_sidecar::failed_lookups::{FailedLookups, LIMITED};
use mokly_source_interface::error::Result;
use mokly_source_interface::read_states::{FileState, ReadStates};
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::side::SideInputs;
use crate::source_paths::{self, INSTALLED_INPUT_PREFIX};
use crate::watch_candidate::optional;

/// The real path of a watch path, none for an absent path, or a failed projection.
type Target = Option<Option<PathBuf>>;

/// The logical name of a watch input, with the rule that its watch follows.
pub(crate) struct Name<'n> {
    text: &'n str,
    /// A candidate Storybook folder, or a link on the way to one. Only a directory there gives a
    /// setup, so a write of a file that the path reaches changes nothing.
    folder: bool,
}

impl<'n> Name<'n> {
    pub(crate) fn folder(text: &'n String) -> Self {
        Self { text, folder: true }
    }
}

impl<'n> From<&'n String> for Name<'n> {
    fn from(text: &'n String) -> Self {
        Self {
            text,
            folder: false,
        }
    }
}

/// The record of a preparation that gets the state of each mapped file.
pub(crate) struct Reads<'a> {
    pub(crate) states: &'a ReadStates,
    /// The state of each file that the sidecar read, by its logical name.
    pub(crate) consumed: Option<&'a BTreeMap<String, String>>,
    /// The files that a failed sidecar request or a failed renderer read or did not find.
    pub(crate) failed: Option<&'a FailedLookups>,
    /// The links that moved after the module resolution followed them, and their earlier
    /// targets. Each input below one of these paths counts as replaced.
    pub(crate) moved: Vec<&'a Path>,
    /// The inputs that changed after a compiler read them, by their logical names.
    pub(crate) replaced: BTreeSet<&'a str>,
}

impl Reads<'_> {
    /// Record the places of `name`. An earlier read of a place keeps its state. The places of
    /// an `installed` name are aliases of one file, so each of them must hold the file that the
    /// sidecar read, also when a moved link left the old file at another place.
    fn record(&self, name: &str, places: &BTreeSet<PathBuf>, installed: bool) {
        let consumed = self.consumed.and_then(|consumed| consumed.get(name));
        let failed = self.failed.and_then(|failed| failed.get(name));
        if let Some(None) = failed {
            for place in places {
                self.states.absent(place);
            }
        } else if failed.and_then(Option::as_deref) == Some(LIMITED) {
            for place in places {
                self.states.limit(place);
            }
        } else if let Some(state) = consumed.or(failed.and_then(Option::as_ref)) {
            let state = FileState::from(state.clone());
            if installed {
                for place in places {
                    self.states.consumed(&[place.clone()].into(), &state);
                }
            } else {
                self.states.consumed(places, &state);
            }
        }
        for place in places {
            if self.replaced.contains(name)
                || self.moved.iter().any(|moved| place.starts_with(moved))
            {
                self.states.replaced(place);
            } else {
                self.states.observe(place);
            }
        }
    }
}

/// The lexical, physical, and canonical watch paths of each logical name.
pub(crate) fn inputs<'n>(
    logical: impl IntoIterator<Item = impl Into<Name<'n>>>,
    root: &Path,
    side: &SideInputs,
    sources: &dyn SourceTree,
    reads: Option<&Reads<'_>>,
) -> Result<WatchInputs> {
    visit(logical, root, side, sources, reads, &mut |_, _| {})
}

/// The watch paths of each logical lookup directory, with the file names in the directory.
pub(crate) fn directories(
    logical: &BTreeMap<String, BTreeSet<String>>,
    root: &Path,
    side: &SideInputs,
    sources: &dyn SourceTree,
) -> Result<WatchInputs> {
    let mut watched = WatchInputs::default();
    for (directory, names) in logical {
        let mapped = inputs([directory], root, side, sources, None)?;
        watched.dependency_roots.extend(mapped.dependency_roots);
        for path in mapped.files {
            let physical = watched.directories.entry(path).or_default();
            physical.extend(names.iter().cloned());
        }
    }
    Ok(watched)
}

/// The same paths, with the real path that each one has now, or none for an absent path. A
/// path whose projection failed has no entry.
pub(crate) fn targeted<'n>(
    logical: impl IntoIterator<Item = impl Into<Name<'n>>>,
    root: &Path,
    side: &SideInputs,
    sources: &dyn SourceTree,
    reads: Option<&Reads<'_>>,
) -> Result<(WatchInputs, BTreeMap<String, Option<PathBuf>>)> {
    let mut targets = BTreeMap::new();
    let inputs = visit(logical, root, side, sources, reads, &mut |name, target| {
        if let Some(target) = target {
            targets.insert(name.to_owned(), target.clone());
        }
    })?;
    Ok((inputs, targets))
}

fn visit<'n>(
    logical: impl IntoIterator<Item = impl Into<Name<'n>>>,
    root: &Path,
    side: &SideInputs,
    sources: &dyn SourceTree,
    reads: Option<&Reads<'_>>,
    mapped: &mut dyn FnMut(&str, &Target),
) -> Result<WatchInputs> {
    let mut inputs = WatchInputs::default();
    for name in logical {
        let Name { text, folder } = name.into();
        let name = text.strip_prefix(INSTALLED_INPUT_PREFIX).unwrap_or(text);
        if name == "node_modules/.mokly-roots" {
            continue;
        }
        let mut places = BTreeSet::new();
        for candidate in side.watch_candidates(name, sources, root)? {
            let dependency_root = match candidate.dependency_root {
                Some(dependency_root) => canonical(sources, &dependency_root)?.1,
                None => None,
            };
            let (target, canonical) = canonical(sources, &candidate.path)?;
            let paths = if folder && reaches_file(sources, &candidate.path)? {
                [link(sources, candidate.path)?, None]
            } else {
                [Some(candidate.path), canonical]
            };
            for path in paths.into_iter().flatten() {
                if let Some(name) = insert(&mut inputs, root, &path, dependency_root.as_deref()) {
                    mapped(&name, &target);
                    places.insert(path);
                }
            }
        }
        if let Some(reads) = reads {
            let installed = source_paths::installed(name)
                .is_some_and(|(index, _)| index < side.dependency_roots.len());
            reads.record(name, &places, installed);
        }
    }
    Ok(inputs)
}

/// Whether `path` reaches an entry that is no directory. The watch plan has a rule of its own for
/// such an entry on the way to a Storybook folder.
fn reaches_file(sources: &dyn SourceTree, path: &Path) -> Result<bool> {
    let node = optional(sources.project(path))?.flatten();
    Ok(node.is_some_and(|node| node.kind != FileKind::Directory))
}

/// The entry at `path` in its real folder, when a link is there. A look through another link
/// above it would count a write of the reached file as a change of the link.
fn link(sources: &dyn SourceTree, path: PathBuf) -> Result<Option<PathBuf>> {
    let node = optional(sources.project(&path))?.flatten();
    if node.is_none_or(|node| node.lexical_kind != FileKind::Symlink) {
        return Ok(None);
    }
    let (Some(folder), Some(name)) = (path.parent(), path.file_name()) else {
        return Ok(None);
    };
    let folder = optional(sources.project(folder))?.flatten();
    Ok(folder.map(|folder| folder.identity.join(name)))
}

/// Keep a failed source read as the failure of an injected provider.
pub(crate) fn provided(mapped: Result<WatchInputs>) -> mokly_css::error::Result<WatchInputs> {
    match mapped {
        Ok(inputs) => Ok(inputs),
        Err(source) => Err(InternalError::Provider {
            source: Box::new(source),
        }
        .into()),
    }
}

/// The target of `path`, and its path below its nearest ancestor that resolves.
fn canonical(sources: &dyn SourceTree, path: &Path) -> Result<(Target, Option<PathBuf>)> {
    let target = optional(sources.project(path))?.map(|node| node.map(|node| node.identity));
    if let Some(Some(identity)) = &target {
        let identity = identity.clone();
        return Ok((target, Some(identity)));
    }
    for ancestor in path.ancestors().skip(1) {
        if let Some(Some(node)) = optional(sources.project(ancestor))? {
            let below = path.strip_prefix(ancestor).unwrap_or(path);
            return Ok((target, Some(node.identity.join(below))));
        }
    }
    Ok((target, None))
}

/// Add an admitted path, and return its name.
fn insert(
    inputs: &mut WatchInputs,
    root: &Path,
    path: &Path,
    dependency_root: Option<&Path>,
) -> Option<String> {
    if !path.starts_with(root)
        && !dependency_root.is_some_and(|dependency_root| path.starts_with(dependency_root))
    {
        return None;
    }
    let name = relative(path, root);
    inputs.files.insert(name.clone());
    if let Some(dependency_root) = dependency_root {
        inputs
            .dependency_roots
            .insert(name.clone(), dependency_root.into());
    }
    Some(name)
}

#[cfg(test)]
#[path = "_tests_/watch_mapping_tests.rs"]
pub(crate) mod watch_mapping_tests;
