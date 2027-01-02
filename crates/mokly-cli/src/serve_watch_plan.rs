//! A watch plan derives only from its plan inputs, so a candidate whose inputs equal the
//! adopted inputs reuses the adopted plan and its targets.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::template_imports::TemplateFolder;
use mokly_cli::serve::PreparedServe;
use mokly_compare::locations::{Locations, SystemLocations};
use mokly_css::dependencies::DirectoryDependency;
use mokly_css::watch_inputs::WatchInputs;
use mokly_server::error::Result;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Plan, TemplateWays};

use crate::serve_watch::{CandidateWatch, watch_result};
use crate::serve_watch_dangling;
use crate::serve_watch_files::Observers;
use crate::serve_watch_rules::RuleLinks;
use crate::serve_watch_ways::{self, Unobserved};

/// The module resolution inputs of a prepared generation.
#[derive(PartialEq)]
pub(super) struct Resolution<'a> {
    pub(super) files: Cow<'a, BTreeSet<String>>,
    /// Resolution directories with the file names they hold.
    directories: Cow<'a, BTreeMap<String, BTreeSet<String>>>,
    /// The dependency folder that admits each file and directory.
    roots: Cow<'a, BTreeMap<String, PathBuf>>,
    /// The folders that the template imports read.
    templates: Cow<'a, BTreeMap<String, Vec<TemplateFolder>>>,
    /// The real path that each file and directory had when the runtime mapped it.
    targets: Cow<'a, BTreeMap<String, Option<PathBuf>>>,
}

/// Every value that the watch plan of a prepared generation reads. A candidate borrows
/// them from its preparation, and a record keeps its own copy.
#[derive(PartialEq)]
pub(super) struct PlanInputs<'a> {
    config: Cow<'a, ResolvedConfig>,
    sources: Cow<'a, [String]>,
    pub(super) directories: Cow<'a, [DirectoryDependency]>,
    resources: BTreeSet<String>,
    pub(super) resolution: Option<Resolution<'a>>,
    pub(super) stylesheet_resolution: WatchInputs,
    /// The files that end the way to a Storybook folder.
    blocked: BTreeSet<PathBuf>,
    /// The real folder of each rule folder behind a link.
    rule_links: RuleLinks,
    /// The links to each place that `serve_watch_dangling::ways` and `serve_watch_folders::ways` find.
    pub(super) template_ways: TemplateWays,
    cache_root: Option<PathBuf>,
    cache_namespace: Option<PathBuf>,
}

impl<'a> PlanInputs<'a> {
    /// Borrow the plan inputs of `prepared`, with one read of each generation value.
    pub(super) fn of(
        prepared: &'a PreparedServe,
        rule_links: RuleLinks,
        files: &dyn Observers,
    ) -> Self {
        let catalogue = prepared.generation.catalogue();
        let generation = catalogue.javascript.generation.as_ref();
        let stylesheet_resolution = prepared.generation.stylesheet_resolution();
        Self {
            template_ways: serve_watch_dangling::ways(
                prepared,
                generation,
                &stylesheet_resolution,
                files,
            ),
            config: Cow::Borrowed(&prepared.config),
            sources: Cow::Borrowed(&catalogue.model.sources),
            directories: Cow::Borrowed(prepared.generation.stylesheet_directories()),
            resources: prepared.generation.watch_files(),
            stylesheet_resolution,
            blocked: prepared
                .read_states
                .as_ref()
                .map_or_else(BTreeSet::new, |reads| reads.blocked()),
            rule_links,
            cache_root: SystemLocations.cache_root().ok().flatten(),
            cache_namespace: SystemLocations.repository(&prepared.config.repo_root).ok(),
            resolution: generation.map(|generation| Resolution {
                files: Cow::Borrowed(&generation.resolution_files),
                directories: Cow::Borrowed(&generation.resolution_directories),
                roots: Cow::Borrowed(&generation.resolution_roots),
                templates: Cow::Borrowed(&generation.template_folders),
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
            blocked,
            rule_links,
            template_ways,
            cache_root,
            cache_namespace,
        } = self;
        PlanInputs {
            config: Cow::Owned(config.into_owned()),
            sources: Cow::Owned(sources.into_owned()),
            directories: Cow::Owned(directories.into_owned()),
            resources,
            stylesheet_resolution,
            blocked,
            rule_links,
            template_ways,
            cache_root,
            cache_namespace,
            resolution: resolution.map(|resolution| Resolution {
                files: Cow::Owned(resolution.files.into_owned()),
                directories: Cow::Owned(resolution.directories.into_owned()),
                roots: Cow::Owned(resolution.roots.into_owned()),
                templates: Cow::Owned(resolution.templates.into_owned()),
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
    /// Resolution directories whose names give no event.
    pub(super) unobserved_directories: BTreeMap<&'a Path, Directory<'a>>,
    /// Folders of template imports whose entries give no event.
    pub(super) unobserved_templates: BTreeMap<&'a Path, &'a [TemplateFolder]>,
    /// The ways to folders of template imports with a link whose change gives no event.
    pub(super) unobserved_ways: Vec<Unobserved<'a>>,
    /// The file states that the preparation of the candidate read. A record keeps none, because
    /// a later preparation with equal inputs reads other states.
    pub(super) reads: Option<&'a ReadStates>,
}

impl Coverage<'_> {
    /// Whether each path gives an event, so that no change can be missed. It names every field, so
    /// a new kind of input does not compile until this decides on it.
    pub(super) fn is_complete(&self) -> bool {
        let Self {
            observed: _,
            unobserved,
            unobserved_directories,
            unobserved_templates,
            unobserved_ways,
            reads: _,
        } = self;
        unobserved.is_empty()
            && unobserved_directories.is_empty()
            && unobserved_templates.is_empty()
            && unobserved_ways.is_empty()
    }
}

/// What the runtime recorded of a resolution directory.
pub(super) struct Directory<'a> {
    pub(super) names: &'a BTreeSet<String>,
    /// The real path at the mapping. A directory that the runtime did not map has none.
    pub(super) mapped: Option<&'a Option<PathBuf>>,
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
            plan.templates(&resolution.templates, &resolution.roots, cache, namespace);
        }
        plan.resolution(
            &inputs.stylesheet_resolution.files,
            &inputs.stylesheet_resolution.directories,
            &inputs.stylesheet_resolution.dependency_roots,
            cache,
            namespace,
        );
        plan.block(&inputs.blocked);
        plan.link_rules(&inputs.rule_links);
        plan.follow_templates(&inputs.template_ways);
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

    /// What `active` can report of the plan of `prepared`, before it takes over the targets of
    /// the plan.
    pub(super) fn coverage<'a>(
        &'a self,
        active: &dyn Observer,
        prepared: &'a PreparedServe,
    ) -> Coverage<'a> {
        let observed = |path: &&Path| path.parent().is_some_and(|parent| active.observes(parent));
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
            unobserved_directories: self
                .plan
                .resolution_directories
                .iter()
                .filter(|(directory, _)| !active.observes(directory))
                .map(|(directory, names)| {
                    let mapped = self.target(directory);
                    (directory.as_path(), Directory { names, mapped })
                })
                .collect(),
            unobserved_templates: self
                .plan
                .template_folders()
                .iter()
                .filter(|(directory, _)| !active.observes(directory))
                .map(|(directory, lookups)| (directory.as_path(), lookups.as_slice()))
                .collect(),
            unobserved_ways: serve_watch_ways::unobserved(&self.plan, active),
            reads: prepared.read_states.as_deref(),
        }
    }

    /// The real path of a mapped resolution path, under the name that the runtime gives it.
    fn target(&self, path: &Path) -> Option<&Option<PathBuf>> {
        let name = relative(path, &self.plan.repository);
        self.inputs.resolution.as_ref()?.targets.get(&name)
    }
}
