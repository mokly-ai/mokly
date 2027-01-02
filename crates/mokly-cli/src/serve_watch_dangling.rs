//! The missing files of a build behind a link that leads nowhere. The place that gives such a link its
//! target has none of the names that a lookup writes, so it needs a watch of its own.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Component, Path, PathBuf};

use mokly_catalogue::config::relative;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_cli::serve::PreparedServe;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_watch::plan::{Limit, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_limited;
use crate::serve_watch_ways;

/// What is at the folder of a name.
#[derive(Clone)]
enum Folder {
    Real(PathBuf),
    /// The link on the way to the folder that leads nowhere.
    Dangling(PathBuf),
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
    let template = |written: &PathBuf| {
        javascript.is_some_and(|generation| {
            generation.template_ways.contains_key(written)
                && !generation.passed_folders.contains(written)
        })
    };
    limited(&starts, template, files)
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
    let mut ways = limited(&starts(&names, files), |_| false, files);
    ways.extend(serve_watch_limited::ways(&lookups.reads, files));
    ways
}

/// The ways of `starts`. Those that no template import needs have a limit for the rebuilds in a row.
fn limited(
    starts: &BTreeMap<PathBuf, PathBuf>,
    template: impl Fn(&PathBuf) -> bool,
    files: &dyn Observers,
) -> TemplateWays {
    let mut ways = serve_watch_ways::ways(starts, files);
    for (written, way) in &mut ways {
        if !template(written) {
            way.limit = Limit::Own;
        }
    }
    ways
}

/// The path of each name without a file in the build that a link leads to a place without a name, as
/// the start of a way. Thousands of names can lie below one link, and it is the start for all of them.
/// As for a folder that is gone, the real path in the build is the written one.
fn starts(names: &Names<'_>, files: &dyn Observers) -> BTreeMap<PathBuf, PathBuf> {
    let mut folders = HashMap::new();
    let mut starts = BTreeMap::new();
    for name in names.files.iter().filter(|name| !(names.found)(name)) {
        let path = names.repository.join(name);
        let outside = path.components().any(|part| part == Component::ParentDir);
        if !outside
            && path.starts_with(names.repository)
            && let Some(start) = start(names, name, path, files, &mut folders)
        {
            starts.insert(start.clone(), start);
        }
    }
    starts
}

fn start(
    names: &Names<'_>,
    name: &str,
    path: PathBuf,
    files: &dyn Observers,
    folders: &mut HashMap<PathBuf, Folder>,
) -> Option<PathBuf> {
    let parent = path.parent()?;
    let real = match folder(parent, files, folders) {
        Folder::Real(real) => real,
        Folder::Dangling(link) => return Some(link),
        Folder::Missing => return None,
    };
    let link = files.link(&path).is_some();
    if !link && real == parent {
        return None;
    }
    let starts = match files.identity(&path).ok().flatten() {
        Some(target) => !names.holds(&target) && (names.absent)(name, &path),
        None => link,
    };
    starts.then_some(path)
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
        Folder::Dangling(path.to_owned())
    } else {
        match path.parent().map(|parent| folder(parent, files, known)) {
            Some(Folder::Dangling(link)) => Folder::Dangling(link),
            _ => Folder::Missing,
        }
    };
    known.insert(path.to_owned(), found.clone());
    found
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_dangling_tests.rs"]
mod serve_watch_dangling_tests;
