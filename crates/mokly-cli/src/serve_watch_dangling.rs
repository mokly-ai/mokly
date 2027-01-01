//! The missing files of a build behind a link that leads nowhere. The place that gives such a link its
//! target has none of the names that a lookup writes, so it needs a watch of its own.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

use mokly_catalogue::config::relative;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_cli::serve::PreparedServe;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_watch::plan::{Plan, TemplateWay, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_state::{self, State};
use crate::serve_watch_ways;

/// What is at the folder of a name.
#[derive(Clone)]
enum Folder {
    Real(PathBuf),
    /// A link on the way to the folder leads nowhere.
    Dangling,
    Missing,
}

/// The names of the inputs of one build.
struct Names<'a> {
    repository: &'a Path,
    files: &'a BTreeSet<String>,
    /// Whether the build surely found a file at a name.
    found: &'a dyn Fn(&str) -> bool,
    /// Whether the build found no file at a name that has one now.
    absent: &'a dyn Fn(&str, &Path) -> bool,
}

/// The ways of a good build: to the folders of its template imports, and through each link that leads
/// nowhere.
pub(super) fn ways(
    prepared: &PreparedServe,
    javascript: Option<&JavaScriptGeneration>,
    stylesheets: &WatchInputs,
    files: &dyn Observers,
) -> TemplateWays {
    let repository = &prepared.config.repo_root;
    let reads = prepared.read_states.as_deref();
    let stylesheets = Names {
        repository,
        files: &stylesheets.files,
        found: &|_| false,
        absent: &|_, path| reads.is_some_and(|reads| reads.changed(path)),
    };
    let mut starts = starts(&stylesheets, files);
    if let Some(generation) = javascript {
        let names = Names {
            repository,
            files: &generation.resolution_files,
            found: &|name| matches!(generation.resolution_targets.get(name), Some(Some(_))),
            absent: &|name, _| generation.resolution_targets.get(name) == Some(&None),
        };
        starts.extend(self::starts(&names, files));
        let written = generation.template_ways.iter();
        starts.extend(written.map(|(path, real)| (path.clone(), real.clone())));
    }
    serve_watch_ways::ways(&starts, files)
}

/// The ways through each link that leads nowhere, after a failed build.
pub(super) fn failed(
    lookups: &CompileLookups,
    repository: &Path,
    files: &dyn Observers,
) -> TemplateWays {
    let names = Names {
        repository,
        files: &lookups.inputs.files,
        found: &|_| false,
        absent: &|_, path| lookups.reads.changed(path),
    };
    serve_watch_ways::ways(&starts(&names, files), files)
}

/// Whether a change of the way of `written` starts one more rebuild. The ways of the template imports
/// have no limit for a change after a rebuild.
pub(super) fn again(
    state: &Mutex<State>,
    (written, way): (&Path, &TemplateWay),
    plan: &Plan,
    files: &dyn Observers,
) -> bool {
    // The plan names the real folders, and the import writes a link to one or a link in one.
    let holder = written.parent().and_then(|path| files.identity(path).ok()?);
    let starts = [Some(written), Some(&way.directory), holder.as_deref()];
    let mut above = starts.into_iter().flatten().flat_map(Path::ancestors);
    if above.any(|folder| plan.template_folders().contains_key(folder)) {
        return true;
    }
    let now = files.now();
    let mut state = serve_watch_state::lock(state);
    let after = state.started;
    state.moves.again(written, after, now)
}

/// The path of each name without a file in the build that a link leads to a place without a name, as
/// the start of a way. As for a folder that is gone, its real path in the build is the written one.
fn starts(names: &Names<'_>, files: &dyn Observers) -> BTreeMap<PathBuf, PathBuf> {
    let mut folders = HashMap::new();
    let mut starts = BTreeMap::new();
    for name in names.files.iter().filter(|name| !(names.found)(name)) {
        let path = names.repository.join(name);
        let outside = path.components().any(|part| part == Component::ParentDir);
        if !outside
            && path.starts_with(names.repository)
            && dangling(names, name, &path, files, &mut folders)
        {
            starts.insert(path.clone(), path);
        }
    }
    starts
}

fn dangling(
    names: &Names<'_>,
    name: &str,
    path: &Path,
    files: &dyn Observers,
    folders: &mut HashMap<PathBuf, Folder>,
) -> bool {
    let Some(parent) = path.parent() else {
        return false;
    };
    let real = match folder(parent, files, folders) {
        Folder::Real(real) => real,
        Folder::Dangling => return true,
        Folder::Missing => return false,
    };
    let link = files.link(path).is_some();
    if !link && real == parent {
        return false;
    }
    match files.identity(path).ok().flatten() {
        Some(target) => !names.holds(&target) && (names.absent)(name, path),
        None => link,
    }
}

impl Names<'_> {
    /// Whether a name of the build gives `path` a watch.
    fn holds(&self, path: &Path) -> bool {
        self.files.contains(&relative(path, self.repository))
    }
}

/// One look gives the answer for each name in the folder and below it.
fn folder(path: &Path, files: &dyn Observers, known: &mut HashMap<PathBuf, Folder>) -> Folder {
    if let Some(known) = known.get(path) {
        return known.clone();
    }
    let found = if let Some(real) = files.identity(path).ok().flatten() {
        Folder::Real(real)
    } else if files.link(path).is_some() {
        Folder::Dangling
    } else {
        match path.parent().map(|parent| folder(parent, files, known)) {
            Some(Folder::Dangling) => Folder::Dangling,
            _ => Folder::Missing,
        }
    };
    known.insert(path.to_owned(), found.clone());
    found
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_dangling_tests.rs"]
mod serve_watch_dangling_tests;
