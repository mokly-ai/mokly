//! The files that the consumer's PostCSS plugins read or looked for in one stylesheet root.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::config::normalize;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::postcss_evidence::Read;
use mokly_sidecar::results::Css;

/// What the requests of one root gave. A good root pays only for the request keys.
#[derive(Default)]
pub(crate) struct RootLookups(Mutex<Requests>);

#[derive(Default)]
struct Requests {
    /// The stylesheet of each request, by the key of its result.
    stylesheets: BTreeMap<String, String>,
    failed: Vec<Arc<FailedLookups>>,
}

impl RootLookups {
    /// Record a request for `stylesheet` by the key of its result.
    pub(crate) fn request(&self, key: &str, stylesheet: &str) {
        self.lock()
            .stylesheets
            .insert(key.into(), stylesheet.into());
    }

    /// Record the files that a failed request gave.
    pub(crate) fn failed(&self, lookups: Option<Arc<FailedLookups>>) {
        self.lock().failed.extend(lookups);
    }

    /// The stylesheet of each request, by the key of its result.
    pub(crate) fn stylesheets(&self) -> BTreeMap<String, String> {
        self.lock().stylesheets.clone()
    }

    /// The files of the failed requests.
    pub(crate) fn failures(&self) -> FailedLookups {
        let requests = self.lock();
        let lookups = requests.failed.iter();
        lookups
            .flat_map(|lookups| lookups.as_ref().clone())
            .collect()
    }

    fn lock(&self) -> MutexGuard<'_, Requests> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }
}

/// The repository name of each file and directory that a good result names. As in the
/// inventory of the result, a path outside the repository or in a package is no input. Only the
/// plugin knows whether it also writes a file that it reads and does not report, so such a file
/// must be `settled`. The write of each attempt would otherwise start the next one.
pub(crate) fn names(
    result: &Css,
    stylesheet: &str,
    source_root: &Path,
    settled: &dyn Fn(&Path) -> bool,
) -> BTreeSet<String> {
    let evidence = &result.read_evidence;
    let reads = evidence.reads.iter().map(|read| match read {
        Read::WholeFile { path, .. } | Read::ByteRange { path, .. } => path,
    });
    let reads = reads.filter(|path| settled(Path::new(path)));
    let folder = source_root.join(stylesheet).parent().map(PathBuf::from);
    let folder = folder.unwrap_or_else(|| source_root.into());
    let dependencies = result.dependencies.iter().map(|input| &input.path);
    dependencies
        .chain(reads)
        .chain(&evidence.modules)
        .chain(&evidence.absent)
        .filter_map(|path| {
            let path = normalize(&folder.join(path));
            let name = path.strip_prefix(source_root).ok()?;
            name.components()
                .all(|part| part.as_os_str() != "node_modules")
                .then(|| name.to_string_lossy().replace('\\', "/"))
        })
        .collect()
}

#[cfg(test)]
#[path = "_tests_/postcss_lookups_tests.rs"]
mod postcss_lookups_tests;
