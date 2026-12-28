//! A failed bundle gives Serve the files whose change can repair it.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::SourceFile;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::results;
use mokly_source_interface::error;
use mokly_source_interface::read_states::ReadStates;

use crate::bundle_watch::Lookups;
use crate::changed_layouts::{self, LayoutRequest};
use crate::error::{RenderError, Result};
use crate::listed_projections::ListedProjections;
use crate::runtime::Runtime;
use crate::side::dependency_roots;
use crate::watch_mapping::{self, Name, Reads};
use crate::{bundle, bundle_attempt, bundle_watch};

/// The files of the good bundle of one Serve preparation. A step after the bundle can fail because
/// of one of them, and its error names none.
#[derive(Clone, Default)]
pub struct BundleRepairs(Arc<Mutex<Option<CompileLookups>>>);

impl BundleRepairs {
    /// Give the files away, so that no later preparation gets them.
    pub fn take(&self) -> Option<CompileLookups> {
        self.lock().take()
    }

    fn lock(&self) -> MutexGuard<'_, Option<CompileLookups>> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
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
        Ok(described) => {
            keep(runtime, &described.0);
            return Ok(described);
        }
        Err(error) => error,
    };
    let side = runtime.side(config);
    let request = LayoutRequest::Bundle;
    changed_layouts::settle_failure(runtime, request, &error, &side, &config.repo_root);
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

fn keep(runtime: &Runtime, generation: &JavaScriptGeneration) {
    if let (Some(repairs), Some(reads)) = (&runtime.bundle_repairs, &runtime.read_states)
        && runtime.watch_stylesheets
    {
        let files = CompileLookups {
            inputs: WatchInputs {
                files: generation.resolution_files.clone(),
                dependency_roots: generation.resolution_roots.clone(),
                ..WatchInputs::default()
            },
            reported: BTreeSet::new(),
            reads: reads.clone(),
        };
        *repairs.lock() = Some(files);
    }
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
    let bounds = [root.clone()].into_iter().chain(dependency_roots(&side));
    let sources = ListedProjections::new(runtime.inventory_tree.clone(), bounds);
    let bundled_names = bundled
        .map(|bundled| bundle_watch::files(runtime, &bundle_attempt::stamp(bundled, root), root));
    let failed_names = failed.into_iter().flat_map(BTreeMap::keys).map(Name::from);
    let names = failed_names.chain(bundled_names.iter().flat_map(Lookups::names));
    let reads = Reads {
        states,
        consumed: bundled.and_then(|bundled| bundled.read_states.as_ref()),
        failed,
        moved: Vec::new(),
        replaced: BTreeSet::new(),
    };
    watch_mapping::inputs(names, root, &side, &sources, Some(&reads))
}
