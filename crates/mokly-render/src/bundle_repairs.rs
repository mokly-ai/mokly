//! A failed bundle gives Serve the files whose change can repair it.

use std::collections::{BTreeMap, BTreeSet};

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

/// Describe the bundle. A failure of a Serve head keeps the files of the failed bundle request,
/// or those of the bundle that a later step rejected.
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
                if let Some(CompileLookups { inputs: own, .. }) = error.lookups() {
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
                        reads: reads.clone(),
                    }),
                }
            }
            Err(_) => error,
        },
    )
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
