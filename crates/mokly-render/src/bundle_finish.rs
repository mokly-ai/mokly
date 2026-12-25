//! Retain the prepared side and expose its immutable rendering identity.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_sidecar::definitions::Definitions;

use crate::bundle::BundleState;
use crate::bundle_watch;
use crate::error::Result;
use crate::leases::{ContextLease, PreparedLease};
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::stylesheet_compiler::StylesheetPreparation;

/// `read_states` holds the states that the sidecar gave with the bundle, and nothing for a
/// bundle that the core retained.
pub(crate) fn finish(
    runtime: &Runtime,
    side: SideInputs,
    compiler: Arc<dyn StylesheetPreparation>,
    context: Option<Arc<ContextLease>>,
    bundle: Arc<BundleState>,
    read_states: Option<BTreeMap<String, String>>,
) -> Result<(JavaScriptGeneration, Definitions)> {
    if let Some(env) = &runtime.vite_base_env {
        env.record(&bundle.stamp.vite_env);
    }
    let watch = bundle_watch::inputs(runtime, &side, &bundle, read_states.as_ref())?;
    let lease = Arc::new(PreparedLease {
        bundle: bundle.clone(),
        side,
        compiler,
        context,
    });
    let mut prepared = runtime.prepared.lock().unwrap_or_else(|e| e.into_inner());
    prepared.retain(|_, value| value.strong_count() > 0);
    prepared.insert(lease.side.context.clone(), Arc::downgrade(&lease));
    Ok((
        JavaScriptGeneration {
            persistence_identity: bundle.persistence_identity.clone(),
            id: bundle.lease.id().to_owned(),
            class_maps_digest: bundle.lease.class_maps_digest.clone(),
            css_context: lease.side.context.clone(),
            modules: bundle.modules.clone(),
            value_imports: bundle.value_imports.clone(),
            folder_graphs: bundle.folder_graphs.clone(),
            plugin_sources: bundle.plugin_sources.clone(),
            package_imports: bundle.package_imports.clone(),
            module_digests: bundle.module_digests.clone(),
            imported_assets: bundle.imported_assets.clone(),
            environment: bundle.render.environment.clone(),
            resolution_digests: bundle.render.resolution_digests.clone(),
            storybook_previews: bundle.render.storybook_previews.clone(),
            root_modules: bundle.root_modules.clone(),
            preview_stylesheet_digests: bundle.render.preview_stylesheet_digests.clone(),
            class_map_digests: bundle.render.class_map_digests.clone(),
            runtime_packages: bundle.render.runtime_packages.clone(),
            unattributed: BTreeSet::new(),
            story_registrations: Default::default(),
            resolution_files: watch.files,
            resolution_directories: watch.directories,
            resolution_roots: watch.roots,
            resolution_targets: watch.targets,
            lease: Some(lease),
        },
        bundle.definitions.clone(),
    ))
}
