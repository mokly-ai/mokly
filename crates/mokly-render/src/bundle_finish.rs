//! Retain the prepared side and expose its immutable rendering identity.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::preload_key::PreloadKey;
use mokly_sidecar::results;

use crate::bundle::BundleState;
use crate::error::Result;
use crate::leases::{ContextLease, PreparedLease};
use crate::runtime::Runtime;
use crate::side::{self, SideInputs};
use crate::sources::SideTree;
use crate::stylesheet_compiler::StylesheetPreparation;
use crate::{bundle_repairs, bundle_watch, repository_loads};

/// `tree` is the tree of the side. `result` is the sidecar result of the bundle, and nothing for
/// a bundle that the core retained.
pub(crate) fn finish(
    runtime: &Runtime,
    tree: &SideTree,
    side: SideInputs,
    compiler: Arc<dyn StylesheetPreparation>,
    context: Option<Arc<ContextLease>>,
    bundle: Arc<BundleState>,
    result: Option<&results::Bundle>,
) -> Result<(JavaScriptGeneration, Definitions)> {
    if let Some(env) = &runtime.vite_base_env {
        env.record(&bundle.stamp.vite_env);
    }
    let loads = bundle.definitions.repository_loads.iter().flatten();
    repository_loads::observe(loads.flat_map(|(_, files)| files), tree)?;
    let inputs = bundle.stamp.vite_env.iter();
    let inputs = inputs.filter_map(|input| Some((&input.name, input.digest.as_ref()?)));
    repository_loads::observe(inputs, tree)?;
    let mut environment = bundle.render.environment.clone();
    let preloads = runtime.pool.preloads(&side.source_root);
    if let Some(digest) = preloads.as_ref().and_then(PreloadKey::digest) {
        environment.push(':');
        environment.push_str(digest);
    }
    let watch = bundle_watch::inputs(runtime, &side, &bundle, result)?;
    bundle_repairs::keep(runtime, &side, &bundle, &watch);
    let lease = Arc::new(PreparedLease {
        bundle: bundle.clone(),
        side,
        compiler,
        context,
        preloads,
    });
    let mut prepared = runtime.prepared.lock().unwrap_or_else(|e| e.into_inner());
    prepared.retain(|_, value| value.strong_count() > 0);
    prepared.insert(lease.side.context.clone(), Arc::downgrade(&lease));
    Ok((
        JavaScriptGeneration {
            persistence_identity: bundle.persistence_identity.clone(),
            id: bundle.lease.id().to_owned(),
            program_digest: bundle.render.program_digest.clone(),
            side: side::identity(runtime.base.as_ref()).to_owned(),
            class_maps_digest: bundle.lease.class_maps_digest.clone(),
            css_context: lease.side.context.clone(),
            modules: bundle.modules.clone(),
            value_imports: bundle.value_imports.clone(),
            linked_names: bundle.linked_names.clone(),
            folder_graphs: bundle.folder_graphs.clone(),
            plugin_sources: bundle.plugin_sources.clone(),
            package_imports: bundle.package_imports.clone(),
            import_links: bundle.import_links.clone(),
            module_digests: bundle.module_digests.clone(),
            imported_assets: bundle.imported_assets.clone(),
            environment,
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
            template_folders: watch.templates,
            template_ways: bundle
                .stamp
                .template_ways()
                .map(|(path, real)| (path.clone(), real.clone()))
                .collect(),
            passed_folders: bundle.stamp.passed_folders.clone(),
            resolution_roots: watch.roots,
            resolution_targets: watch.targets,
            lease: Some(lease),
        },
        bundle.definitions.clone(),
    ))
}
