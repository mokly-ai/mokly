//! A failed bundle gives Serve the files whose change can repair it.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::SourceFile;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::failed_lookups::{FailedLookups, LIMITED};
use mokly_sidecar::postcss_evidence::Read;
use mokly_sidecar::results;
use mokly_sidecar::storybook::FailedMainReads;
use mokly_source_interface::error;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::bundle::BundleState;
use crate::bundle_watch::{BundleWatch, Lookups};
use crate::changed_layouts::LayoutRequest;
use crate::changed_layouts_failure::settle_failure;
use crate::error::{RenderError, Result};
use crate::listed_projections::ListedProjections;
use crate::runtime::Runtime;
use crate::side::{SideInputs, dependency_roots};
use crate::watch_mapping::{self, Name, Reads};
use crate::{bundle, bundle_attempt, bundle_watch};

/// The files of the good bundle of one Serve preparation, or of its failed read of `main.*`. A step
/// after the bundle can fail because of one of them, and neither error names its files.
#[derive(Clone, Default)]
pub struct BundleRepairs(Arc<Mutex<Option<Kept>>>);

impl BundleRepairs {
    /// Give the files to a failure, so that no later preparation gets them.
    pub fn take(&self) -> Option<CompileLookups> {
        let kept = self.lock().take();
        kept.map(Kept::lookups)
    }

    /// Forget the files. A good build watches no place that only a failed renderer missed.
    pub fn clear(&self) {
        self.lock().take();
    }

    fn lock(&self) -> MutexGuard<'_, Option<Kept>> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }
}

struct Kept {
    files: WatchInputs,
    reads: Arc<ReadStates>,
    /// The places where a file can give a missing import of a failed renderer a target.
    places: FailedLookups,
    root: PathBuf,
    side: SideInputs,
    tree: Arc<dyn SourceTree>,
}

impl Kept {
    /// Map the places only now, because a good build must not compare their states.
    fn lookups(self) -> CompileLookups {
        let reads = Reads {
            states: &self.reads,
            consumed: None,
            failed: Some(&self.places),
            moved: Vec::new(),
            replaced: BTreeSet::new(),
        };
        let sources = sources(self.tree, &self.root, &self.side);
        let places = self.places.keys();
        let mut inputs = self.files;
        // The failure keeps its own error, with the files of the bundle.
        if let Ok(places) =
            watch_mapping::inputs(places, &self.root, &self.side, &sources, Some(&reads))
        {
            inputs.files.extend(places.files);
            inputs.dependency_roots.extend(places.dependency_roots);
        }
        CompileLookups {
            inputs,
            reported: BTreeSet::new(),
            reads: self.reads,
        }
    }
}

impl Runtime {
    /// Record the state of each file that this attempt reads in `states`.
    pub fn with_read_states(mut self, states: Arc<ReadStates>) -> Self {
        if let Some(links) = &self.folder_links {
            states.follow(links.clone());
        }
        self.read_states = Some(states);
        self
    }

    /// Keep the files of the good bundle of this attempt in `repairs`.
    pub fn with_bundle_repairs(mut self, repairs: BundleRepairs) -> Self {
        self.bundle_repairs = Some(repairs);
        self
    }
}

/// Describe the bundle. A failure of a Serve head keeps the files of the failed bundle request,
/// or those of the bundle that a later step rejected. A good bundle gives its files to the
/// preparation, because a step after the description can also reject it.
pub(crate) fn describe(
    runtime: &Runtime,
    config: &ResolvedConfig,
    files: &[SourceFile],
) -> Result<(JavaScriptGeneration, Definitions)> {
    let mut bundled = None;
    let error = match bundle::describe(runtime, config, files, &mut bundled) {
        Ok(described) => return Ok(described),
        Err(error) => error,
    };
    let side = runtime.side(config);
    let request = LayoutRequest::Bundle;
    settle_failure(runtime, request, &error, &side, &config.repo_root);
    let Some(reads) = runtime
        .read_states
        .as_ref()
        .filter(|_| runtime.watch_stylesheets && error.repairable())
    else {
        return Err(error);
    };
    let failed = error.sidecar_lookups();
    if bundled.is_none() && failed.is_none() {
        return Err(error);
    }
    Err(
        match mapped(runtime, config, bundled.as_ref(), failed, reads) {
            Ok(mut inputs) => {
                let mut reported = BTreeSet::new();
                if let Some(CompileLookups {
                    inputs: own,
                    reported: folders,
                    ..
                }) = error.lookups()
                {
                    reported.clone_from(folders);
                    inputs.files.extend(own.files.iter().cloned());
                    let roots = own.dependency_roots.iter();
                    inputs
                        .dependency_roots
                        .extend(roots.map(|(path, root)| (path.clone(), root.clone())));
                }
                RenderError::Repairable {
                    source: Box::new(error),
                    lookups: Box::new(CompileLookups {
                        inputs,
                        reported,
                        reads: reads.clone(),
                    }),
                }
            }
            Err(_) => error,
        },
    )
}

/// Keep the files of a good bundle for a step after it that fails.
pub(crate) fn keep(
    runtime: &Runtime,
    side: &SideInputs,
    bundle: &BundleState,
    watch: &BundleWatch,
) {
    if let (Some(repairs), Some(reads)) = (&runtime.bundle_repairs, &runtime.read_states)
        && runtime.watch_stylesheets
    {
        *repairs.lock() = Some(Kept {
            files: WatchInputs {
                files: watch.files.clone(),
                dependency_roots: watch.roots.clone(),
                ..WatchInputs::default()
            },
            reads: reads.clone(),
            places: bundle.missing_places.clone(),
            root: bundle.repository.clone(),
            side: side.clone(),
            tree: runtime.inventory_tree.clone(),
        });
    }
}

/// Keep the files of a failed read of `main.*`. A file whose bytes changed after the read counts
/// as replaced, so Serve also sees a repair that a person saved during the attempt.
pub(crate) fn keep_main(runtime: &Runtime, config: &ResolvedConfig, main: &FailedMainReads) {
    let (Some(repairs), Some(reads)) = (&runtime.bundle_repairs, &runtime.read_states) else {
        return;
    };
    if !runtime.watch_stylesheets {
        return;
    }
    let root = &config.repo_root;
    let side = runtime.side(config);
    let read = main.inputs.iter().filter_map(|input| match input {
        Read::WholeFile { path, digest, .. } => Some((path, digest)),
        _ => None,
    });
    let changed = |(path, digest): &(&String, &String)| {
        !WorkingTree
            .digest_unretained(&root.join(path))
            .is_ok_and(|current| current == **digest)
    };
    let absent = main.absent_inputs.iter();
    let absent: FailedLookups = absent.map(|path| (path.clone(), None)).collect();
    let names = read.clone().map(|(path, _)| path);
    let names = names.chain(absent.keys()).chain(&main.unreadable_inputs);
    let mapped = watch_mapping::inputs(
        names,
        root,
        &side,
        &sources(runtime.inventory_tree.clone(), root, &side),
        Some(&Reads {
            states: reads,
            consumed: None,
            failed: Some(&absent),
            moved: Vec::new(),
            replaced: read
                .clone()
                .filter(changed)
                .map(|(path, _)| path.as_str())
                .collect(),
        }),
    );
    // The failure keeps its own error when the files have no watch path.
    if let Ok(files) = mapped {
        *repairs.lock() = Some(Kept {
            files,
            reads: reads.clone(),
            places: FailedLookups::new(),
            root: root.clone(),
            side,
            tree: runtime.inventory_tree.clone(),
        });
    }
}

fn sources(tree: Arc<dyn SourceTree>, root: &Path, side: &SideInputs) -> ListedProjections {
    let bounds = [root.to_path_buf()]
        .into_iter()
        .chain(dependency_roots(side));
    ListedProjections::new(tree, bounds)
}

/// The watch paths of a bundle and of a failed request, with the states that the sidecar gave.
fn mapped(
    runtime: &Runtime,
    config: &ResolvedConfig,
    bundled: Option<&results::Bundle>,
    failed: Option<&FailedLookups>,
    states: &ReadStates,
) -> error::Result<WatchInputs> {
    let root = &config.repo_root;
    let side = runtime.side(config);
    let sources = sources(runtime.inventory_tree.clone(), root, &side);
    let mut lookups = bundled.map_or_else(FailedLookups::new, bundle_attempt::missing_places);
    for (name, state) in failed.into_iter().flatten() {
        let place = lookups.entry(name.clone()).or_insert_with(|| state.clone());
        // A place where one request found no file counts as absent.
        if state.is_none() {
            *place = None;
        }
    }
    for name in bundled
        .iter()
        .flat_map(|bundled| &bundled.compiled.limited_places)
    {
        let limited = || Some(LIMITED.into());
        lookups.entry(name.clone()).or_insert_with(limited);
    }
    let bundled_names = bundled
        .map(|bundled| bundle_watch::files(runtime, &bundle_attempt::stamp(bundled, root), root));
    let failed_names = lookups.keys().map(Name::from);
    let names = failed_names.chain(bundled_names.iter().flat_map(Lookups::names));
    let reads = Reads {
        states,
        consumed: bundled.and_then(|bundled| bundled.read_states.as_ref()),
        failed: Some(&lookups),
        moved: Vec::new(),
        replaced: BTreeSet::new(),
    };
    watch_mapping::inputs(names, root, &side, &sources, Some(&reads))
}

#[cfg(test)]
#[path = "_tests_/bundle_repairs_tests.rs"]
mod bundle_repairs_tests;
