//! The files that the consumer's PostCSS plugins read or looked for in one stylesheet root.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::config::normalize;
use mokly_css::dependencies::DirectoryDependency;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::postcss_evidence::Read;
use mokly_sidecar::results::{Dependency, DependencyKind};

use crate::postcss_cache::CssEvidence;
use crate::postcss_replaced::LastReads;

/// What the requests of one root gave. A good root pays only for a pointer to the evidence of
/// each result, until this evidence is larger than `limit`.
#[derive(Default)]
pub(crate) struct RootLookups {
    limit: usize,
    requests: Mutex<Requests>,
}

#[derive(Default)]
struct Requests {
    /// The good results whose evidence is not in `inputs` yet, by their keys.
    results: BTreeMap<String, GoodResult>,
    retained_bytes: usize,
    inputs: GoodInputs,
    failed: Vec<Arc<Repairs>>,
}

/// The stylesheet of a good result, and what the result says about its inputs.
type GoodResult = (String, Arc<CssEvidence>);

/// The inputs of good results. The reads of one context repeat in each of its results, so this
/// holds each file once.
#[derive(Default)]
struct GoodInputs {
    files: BTreeSet<String>,
    /// The folders that the plugins reported for each stylesheet, as they named them.
    folders: Vec<(String, Dependency)>,
    reads: LastReads,
}

/// What a failed request gave to repair it.
#[derive(Default)]
pub(crate) struct Repairs {
    pub(crate) files: FailedLookups,
    /// The folders that the plugins reported before the failure.
    pub(crate) folders: Vec<DirectoryDependency>,
}

impl RootLookups {
    pub(crate) fn new(limit: usize) -> Self {
        Self {
            limit,
            requests: Mutex::default(),
        }
    }

    /// Keep the evidence of a good result for `stylesheet`. A later step can still reject the
    /// result, and the cache can drop its record before that. `source_root` holds the files.
    pub(crate) fn good(
        &self,
        key: &str,
        stylesheet: &str,
        evidence: &Arc<CssEvidence>,
        source_root: &Path,
    ) {
        let mut requests = self.lock();
        let result = (stylesheet.into(), evidence.clone());
        if requests.results.insert(key.into(), result).is_none() {
            requests.retained_bytes += evidence.retained_bytes;
        }
        if requests.retained_bytes > self.limit {
            requests.name(source_root);
        }
    }

    /// Record what a failed request gave.
    pub(crate) fn failed(&self, repairs: Option<Arc<Repairs>>) {
        self.lock().failed.extend(repairs);
    }

    /// The files of the good results.
    pub(crate) fn files(&self, source_root: &Path) -> BTreeSet<String> {
        self.lock().name(source_root).files.clone()
    }

    /// The bytes that the plugins of the good results read.
    pub(crate) fn reads(&self, source_root: &Path) -> LastReads {
        self.lock().name(source_root).reads.clone()
    }

    /// The folders that each good result reported, with its stylesheet.
    pub(crate) fn reports(&self, source_root: &Path) -> Vec<(String, Dependency)> {
        self.lock().name(source_root).folders.clone()
    }

    /// The files of the failed requests.
    pub(crate) fn failures(&self) -> FailedLookups {
        let requests = self.lock();
        let repairs = requests.failed.iter();
        repairs.flat_map(|repairs| repairs.files.clone()).collect()
    }

    /// The reported folders of the failed requests.
    pub(crate) fn folders(&self) -> BTreeSet<DirectoryDependency> {
        let requests = self.lock();
        let repairs = requests.failed.iter();
        repairs
            .flat_map(|repairs| repairs.folders.clone())
            .collect()
    }

    fn lock(&self) -> MutexGuard<'_, Requests> {
        self.requests
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

impl Requests {
    /// Replace the kept evidence with the inputs that it names.
    fn name(&mut self, source_root: &Path) -> &GoodInputs {
        self.retained_bytes = 0;
        for (stylesheet, evidence) in std::mem::take(&mut self.results).into_values() {
            let files = names(&evidence, &stylesheet, source_root);
            self.inputs.files.extend(files);
            let folders = evidence.dependencies.iter();
            let folders = folders.filter(|input| matches!(input.kind, DependencyKind::Directory));
            let folders = folders.map(|folder| (stylesheet.clone(), folder.clone()));
            self.inputs.folders.extend(folders);
            let folder = folder(&stylesheet, source_root);
            let name = |path: &str| name(path, &folder, source_root);
            self.inputs.reads.add(&evidence.read_evidence, name);
        }
        &self.inputs
    }
}

/// The repository name of each file and directory that a good result names. As in the
/// inventory of the result, a path outside the repository or in a package is no input.
pub(crate) fn names(
    result: &CssEvidence,
    stylesheet: &str,
    source_root: &Path,
) -> BTreeSet<String> {
    let evidence = &result.read_evidence;
    let reads = evidence.reads.iter().map(|read| match read {
        Read::WholeFile { path, .. } | Read::ByteRange { path, .. } => path,
    });
    let folder = folder(stylesheet, source_root);
    let dependencies = result.dependencies.iter().map(|input| &input.path);
    dependencies
        .chain(reads)
        .chain(&evidence.modules)
        .chain(&evidence.absent)
        .filter_map(|path| name(path, &folder, source_root))
        .collect()
}

/// The folder of `stylesheet`, which a relative path of its result starts from.
fn folder(stylesheet: &str, source_root: &Path) -> PathBuf {
    let folder = source_root.join(stylesheet).parent().map(PathBuf::from);
    folder.unwrap_or_else(|| source_root.into())
}

fn name(path: &str, folder: &Path, source_root: &Path) -> Option<String> {
    let path = normalize(&folder.join(path));
    let name = path.strip_prefix(source_root).ok()?;
    name.components()
        .all(|part| part.as_os_str() != "node_modules")
        .then(|| name.to_string_lossy().replace('\\', "/"))
}

#[cfg(test)]
#[path = "_tests_/postcss_lookups_tests.rs"]
mod postcss_lookups_tests;
