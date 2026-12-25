//! A watch plan derives only from its plan inputs, so a candidate whose inputs equal the
//! adopted inputs reuses the adopted plan and its targets.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_cli::serve::PreparedServe;
use mokly_compare::locations::{Locations, SystemLocations};
use mokly_css::dependencies::DirectoryDependency;
use mokly_server::error::Result;
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use crate::serve_watch::{CandidateWatch, watch_result};

/// The module resolution inputs of a prepared generation.
#[derive(PartialEq)]
struct Resolution<'a> {
    files: Cow<'a, BTreeSet<String>>,
    /// Resolution directories with the file names they hold.
    directories: Cow<'a, BTreeMap<String, BTreeSet<String>>>,
    /// The dependency folder that admits each file and directory.
    roots: Cow<'a, BTreeMap<String, PathBuf>>,
    /// The real path that each file had when the runtime mapped it.
    targets: Cow<'a, BTreeMap<String, Option<PathBuf>>>,
}

/// Every value that the watch plan of a prepared generation reads. A candidate borrows
/// them from its preparation, and a record keeps its own copy.
#[derive(PartialEq)]
pub(super) struct PlanInputs<'a> {
    config: Cow<'a, ResolvedConfig>,
    sources: Cow<'a, [String]>,
    directories: Cow<'a, [DirectoryDependency]>,
    resources: BTreeSet<String>,
    resolution: Option<Resolution<'a>>,
    stylesheet_resolution: BTreeSet<String>,
    stylesheet_resolution_roots: BTreeMap<String, PathBuf>,
    cache_root: Option<PathBuf>,
    cache_namespace: Option<PathBuf>,
}

impl<'a> PlanInputs<'a> {
    /// Borrow the plan inputs of `prepared`, with one read of each generation value.
    pub(super) fn of(prepared: &'a PreparedServe) -> Self {
        let catalogue = prepared.generation.catalogue();
        Self {
            config: Cow::Borrowed(&prepared.config),
            sources: Cow::Borrowed(&catalogue.model.sources),
            directories: Cow::Borrowed(prepared.generation.stylesheet_directories()),
            resources: prepared.generation.watch_files(),
            stylesheet_resolution: prepared.generation.stylesheet_resolution_files(),
            stylesheet_resolution_roots: prepared.generation.stylesheet_resolution_roots(),
            cache_root: SystemLocations.cache_root().ok().flatten(),
            cache_namespace: SystemLocations.repository(&prepared.config.repo_root).ok(),
            resolution: catalogue
                .javascript
                .generation
                .as_ref()
                .map(|generation| Resolution {
                    files: Cow::Borrowed(&generation.resolution_files),
                    directories: Cow::Borrowed(&generation.resolution_directories),
                    roots: Cow::Borrowed(&generation.resolution_roots),
                    targets: Cow::Borrowed(&generation.resolution_targets),
                }),
        }
    }

    /// Copy each borrowed input, so that a record can keep the inputs.
    fn into_owned(self) -> PlanInputs<'static> {
        let Self {
            config,
            sources,
            directories,
            resources,
            resolution,
            stylesheet_resolution,
            stylesheet_resolution_roots,
            cache_root,
            cache_namespace,
        } = self;
        PlanInputs {
            config: Cow::Owned(config.into_owned()),
            sources: Cow::Owned(sources.into_owned()),
            directories: Cow::Owned(directories.into_owned()),
            resources,
            stylesheet_resolution,
            stylesheet_resolution_roots,
            cache_root,
            cache_namespace,
            resolution: resolution.map(|resolution| Resolution {
                files: Cow::Owned(resolution.files.into_owned()),
                directories: Cow::Owned(resolution.directories.into_owned()),
                roots: Cow::Owned(resolution.roots.into_owned()),
                targets: Cow::Owned(resolution.targets.into_owned()),
            }),
        }
    }
}

/// The paths of a plan, split by what the watcher of a preparation can report. An event of an
/// exact file needs a watch of its parent. An event of a name needs a watch of its directory.
pub(super) struct Coverage<'a> {
    /// Exact files whose change gives an event.
    pub(super) observed: BTreeSet<&'a Path>,
    /// Exact files whose change gives no event, each with the real path that it had when the
    /// runtime mapped it. A file that the runtime did not map has none.
    pub(super) unobserved: BTreeMap<&'a Path, Option<&'a Option<PathBuf>>>,
    /// Resolution directories whose new and removed names give an event.
    pub(super) observed_directories: BTreeSet<&'a Path>,
    /// Resolution directories whose names give no event, each with its recorded names.
    pub(super) unobserved_directories: BTreeMap<&'a Path, &'a BTreeSet<String>>,
}

/// A watch plan with the inputs that it derives from and its targets.
pub(super) struct PlanRecord {
    inputs: PlanInputs<'static>,
    /// The plan of the inputs.
    pub(super) plan: Plan,
    targets: BTreeSet<PathBuf>,
}

impl PlanRecord {
    /// Build the plan of `inputs` and its targets, and keep a copy of the inputs.
    pub(super) fn new(inputs: PlanInputs<'_>) -> Result<Self> {
        let mut plan = watch_result(Plan::new(
            &inputs.config,
            &inputs.sources,
            &inputs.directories,
            &inputs.resources,
        ))?;
        let cache = inputs.cache_root.as_deref();
        let namespace = inputs.cache_namespace.as_deref();
        if let Some(resolution) = &inputs.resolution {
            plan.resolution(
                &resolution.files,
                &resolution.directories,
                &resolution.roots,
                cache,
                namespace,
            );
        }
        plan.resolution(
            &inputs.stylesheet_resolution,
            &BTreeMap::new(),
            &inputs.stylesheet_resolution_roots,
            cache,
            namespace,
        );
        let targets = plan.targets();
        Ok(Self {
            inputs: inputs.into_owned(),
            plan,
            targets,
        })
    }

    /// Whether `inputs` equal the inputs of this record, so their plan equals this plan.
    pub(super) fn matches(&self, inputs: &PlanInputs<'_>) -> bool {
        self.inputs == *inputs
    }

    /// The watch candidate of this plan with `observer`.
    pub(super) fn candidate(
        self: Arc<Self>,
        observer: Arc<dyn Observer>,
        recheck: bool,
    ) -> CandidateWatch {
        CandidateWatch {
            observer,
            recheck,
            record: self,
        }
    }

    /// What `active` can report of the plan, before it takes over the targets of the plan.
    pub(super) fn coverage(&self, active: &dyn Observer) -> Coverage<'_> {
        let observed = |path: &&Path| path.parent().is_some_and(|parent| active.observes(parent));
        let (observed_directories, unobserved_directories): (BTreeMap<_, _>, BTreeMap<_, _>) = self
            .plan
            .resolution_directories
            .iter()
            .map(|(directory, names)| (directory.as_path(), names))
            .partition(|(directory, _)| active.observes(directory));
        Coverage {
            observed: self
                .plan
                .exact
                .keys()
                .map(PathBuf::as_path)
                .filter(observed)
                .collect(),
            unobserved: self
                .targets
                .iter()
                .filter(|path| self.plan.exact.contains_key(*path))
                .filter(|path| !self.plan.roots.contains(*path))
                .map(PathBuf::as_path)
                .filter(|path| !observed(path))
                .map(|path| (path, self.target(path)))
                .collect(),
            observed_directories: observed_directories.into_keys().collect(),
            unobserved_directories,
        }
    }

    /// The real path of a mapped resolution file, under the name that the runtime gives it.
    fn target(&self, path: &Path) -> Option<&Option<PathBuf>> {
        let name = path
            .strip_prefix(&self.plan.repository)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");
        self.inputs.resolution.as_ref()?.targets.get(&name)
    }
}
