//! Bundle only changed JavaScript and isolate class maps across retained graphs.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Weak};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::SourceFile;
use mokly_catalogue::render_sources::{JavaScriptFolderGraph, JavaScriptGeneration};
use mokly_model::material::digest;
use mokly_model::storybook::StorybookEntry;
use mokly_sidecar::compiled::ReuseEvidence;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::{Bundle, BundleCapture, Call, CssModules};
use mokly_sidecar::postcss_preparation::PostcssPreparation;
use mokly_sidecar::results;

use crate::bundle_styles::ModuleGraph;
use crate::error::{RenderError, Result};
use crate::graph_names::GraphNames;
use crate::input_stamp::InputStamp;
use crate::leases::{BundleLease, ContextLease};
use crate::postcss_owners::PostcssOwners;
use crate::program_digest::program_digest;
use crate::render_environment::RenderEnvironment;
use crate::renderer_copies::RendererRoots;
use crate::runtime::Runtime;
use crate::stylesheet_compiler::StylesheetPreparation;
use crate::stylesheets::StylesheetAttempt;
use crate::{
    bundle_attempt, bundle_finish, bundle_inputs, bundle_styles, persistent_identity,
    render_environment, repository_loads,
};
use crate::{physical_inputs, sources, stylesheets, template_lookups, vite_folder_graphs};

#[derive(Clone)]
pub(crate) struct BundleState {
    pub(crate) persistence_identity: Option<String>,
    pub(crate) repository: PathBuf,
    pub(crate) settings: String,
    pub(crate) storybook_entries: BTreeMap<String, Arc<Vec<StorybookEntry>>>,
    pub(crate) lease: Arc<BundleLease>,
    pub(crate) definitions: Definitions,
    pub(crate) modules: BTreeMap<String, Vec<String>>,
    pub(crate) value_imports: BTreeMap<String, BTreeSet<String>>,
    pub(crate) linked_names: BTreeMap<String, Vec<(String, String)>>,
    pub(crate) root_modules: BTreeMap<String, String>,
    pub(crate) folder_graphs: Arc<[JavaScriptFolderGraph]>,
    pub(crate) plugin_sources: Vec<String>,
    pub(crate) package_imports: BTreeSet<String>,
    pub(crate) import_links: Vec<String>,
    pub(crate) module_digests: BTreeMap<String, Option<String>>,
    pub(crate) imported_assets: BTreeSet<String>,
    pub(crate) render: RenderEnvironment,
    pub(crate) stamp: InputStamp,
    pub(crate) toolchain: String,
    pub(crate) reuse_evidence: Arc<ReuseEvidence>,
    pub(crate) missing_places: FailedLookups,
}

/// `bundled` keeps the result of the last bundle request, also when a later step fails.
pub(crate) fn describe(
    runtime: &Runtime,
    config: &ResolvedConfig,
    files: &[SourceFile],
    bundled: &mut Option<results::Bundle>,
) -> Result<(JavaScriptGeneration, Definitions)> {
    let side = runtime.side(config);
    let mut params = bundle_inputs::params(config, files, &side);
    let cache_key =
        bundle_inputs::cache_key(config, &params, &side, runtime.dependency_tree.as_ref())?;
    let storybook_entries = config.storybook_entries(files);
    let candidates: BTreeMap<_, _> = runtime
        .bundles
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .values()
        .filter_map(Weak::upgrade)
        .filter(|state| state.settings == cache_key)
        .map(|state| (state.lease.id().to_owned(), state))
        .collect();
    let tree = sources::reader(runtime, config, &side);
    let mut candidates: Vec<_> = candidates
        .into_values()
        .filter(|state| {
            state.stamp.matches(tree.as_ref())
                && state
                    .stamp
                    .vite_env_current(runtime.dependency_tree.as_ref())
                && runtime.folder_links_current(&state.stamp)
                && runtime.templates_lead_current(&state.stamp)
                && (physical_inputs::current(
                    &state.reuse_evidence,
                    runtime.physical_inputs.as_ref(),
                ) || runtime.bundle_capture == BundleCapture::ServeEdit
                    && !state.toolchain.is_empty()
                    && physical_inputs::marked_current(
                        &state.reuse_evidence,
                        runtime.physical_inputs.as_ref(),
                    ))
        })
        .collect();
    candidates.sort_by_key(|state| !state.reuse_evidence.captured());
    let StylesheetAttempt { compiler, context } = stylesheets::attempt(runtime, config, &side);
    let story_folders = config.storybook_folders(files);
    let prepare_styles = |params: &Bundle, modules, values, names: GraphNames<'_>| {
        bundle_styles::prepare(
            compiler.as_ref(),
            ModuleGraph::new(modules, values),
            names,
            params,
            &RendererRoots::new(config, files, names, &BTreeSet::new())?,
            &bundle_attempt::story_previews(names.previews, modules, &story_folders),
            &PostcssOwners::new(config, files, names),
        )
    };
    let mut prepared_maps = None;
    if let Some(previous) = candidates.first() {
        let names = GraphNames {
            previews: &previous.render.storybook_previews,
            roots: &previous.root_modules,
            graphs: &previous.folder_graphs,
        };
        let maps = prepare_styles(&params, &previous.modules, &previous.value_imports, names)?;
        let digest = maps.fingerprint();
        if let Some(existing) = candidates
            .iter()
            .find(|state| state.lease.class_maps_digest == digest)
        {
            let existing = if existing.storybook_entries == storybook_entries {
                existing.clone()
            } else {
                let definitions = bundle_attempt::describe_generation(
                    runtime,
                    existing.lease.id(),
                    &storybook_entries,
                )?;
                let refreshed = Arc::new(BundleState {
                    storybook_entries,
                    definitions,
                    ..existing.as_ref().clone()
                });
                bundle_attempt::remember(runtime, &refreshed);
                refreshed
            };
            bundle_attempt::served(runtime, &existing.lease.epoch);
            return bundle_finish::finish(runtime, &tree, side, compiler, context, existing, None);
        }
        prepared_maps = Some(maps);
    }
    let evaluation = |maps: &str| digest(format!("{cache_key}{maps}").as_bytes());
    let prepared_digest = prepared_maps.as_ref().map(|maps| maps.fingerprint());
    params.evaluation = Some(evaluation(prepared_digest.as_deref().unwrap_or_default()));
    let preparation = attempt_preparation(runtime, config, compiler.as_ref(), context.as_ref());
    let live_leases = runtime.bundle_leases.live();
    let (result, mut epoch) = bundle_attempt::request(runtime, &params, preparation)?;
    let mut result = bundled.insert(result);
    bundle_attempt::record_usage(runtime, &side, result);
    let mut modules = bundle_attempt::modules(result);
    let mut folder_graphs = vite_folder_graphs::graphs(result);
    let maps = match prepared_maps {
        Some(maps) => maps,
        None => {
            let names = GraphNames {
                previews: &bundle_attempt::selected_previews(result),
                roots: &result.compiled.root_modules,
                graphs: &folder_graphs,
            };
            let values = bundle_attempt::value_imports(&result.modules);
            prepare_styles(&params, &modules, &values, names)?
        }
    };
    let class_maps_digest = maps.fingerprint();
    let needs_evaluation = match live_leases.get(&result.generation) {
        Some(previous) => previous.class_maps_digest != class_maps_digest,
        None => {
            result.already_described
                && prepared_digest.as_deref() != Some(class_maps_digest.as_str())
        }
    };
    if needs_evaluation {
        params.evaluation = Some(evaluation(&class_maps_digest));
        let evaluated;
        (evaluated, epoch) = bundle_attempt::request(runtime, &params, None)?;
        result = bundled.insert(evaluated);
        bundle_attempt::record_usage(runtime, &side, result);
        modules = bundle_attempt::modules(result);
        folder_graphs = vite_folder_graphs::graphs(result);
    }
    vite_folder_graphs::include_styles(&mut folder_graphs, &maps);
    let folder_maps = maps.folder_maps();
    let mut render = render_environment::derive(
        &params,
        result,
        &maps.maps,
        &maps.named_exports,
        runtime
            .base
            .as_ref()
            .map_or(&config.repo_root, |base| &base.working_root),
        runtime
            .base
            .as_ref()
            .and_then(|base| base.cache_namespace.as_deref()),
    );
    render.resolution_digests.extend(maps.inputs);
    render.preview_stylesheet_digests = maps.preview_inputs;
    render.program_digest = program_digest(&params, &result.compiled);
    let stamp = bundle_attempt::stamp(result, &config.repo_root);
    let mut module_digests = result
        .modules
        .iter()
        .map(|module| (module.path.clone(), module.digest.clone()))
        .collect();
    let named = |selects: fn(&results::Module) -> bool| {
        let modules = result.modules.iter().filter(|module| selects(module));
        modules.map(|module| module.path.clone()).collect()
    };
    let imported_assets = named(|module| module.imported_asset == Some(true));
    let package_imports = named(|module| module.package_import == Some(true));
    let lease = if let Some(lease) = live_leases.get(&result.generation) {
        lease.clone()
    } else {
        if let Err(source) = runtime.pool.request(Call::CssModules(CssModules {
            generation: epoch.id.clone(),
            class_maps: maps.maps,
            named_exports: params.vite.then_some(maps.named_exports),
            folder_graphs: folder_maps,
        })) {
            return Err(RenderError::Sidecar { source });
        }
        runtime.bundle_leases.remember(BundleLease {
            epoch,
            class_maps_digest,
        })
    };
    let definitions = match bundle_attempt::existing(runtime, lease.id()) {
        Some(state) if state.storybook_entries == storybook_entries => state.definitions.clone(),
        _ => bundle_attempt::describe_generation(runtime, lease.id(), &storybook_entries)?,
    };
    let mut values = bundle_attempt::value_imports(&result.modules);
    if let Some(loads) = &definitions.repository_loads {
        let loads = repository_loads::authored(loads, tree.as_ref(), &config.repo_root)?;
        repository_loads::include(&loads, &mut values, &mut module_digests, &mut folder_graphs);
    }
    let state = Arc::new(BundleState {
        persistence_identity: persistent_identity::compilation(&result.compiled),
        repository: config.repo_root.clone(),
        settings: cache_key,
        storybook_entries,
        lease,
        definitions,
        modules,
        value_imports: values,
        linked_names: template_lookups::linked_names(&result.modules),
        root_modules: result.compiled.root_modules.clone(),
        folder_graphs: Arc::from(folder_graphs),
        plugin_sources: bundle_attempt::plugin_sources(result),
        package_imports,
        import_links: result.compiled.import_links.clone(),
        module_digests,
        imported_assets,
        render,
        stamp,
        toolchain: result.compiled.toolchain.clone(),
        reuse_evidence: result.compiled.reuse_evidence.clone(),
        missing_places: bundle_attempt::missing_places(result),
    });
    bundle_attempt::remember(runtime, &state);
    bundle_finish::finish(runtime, &tree, side, compiler, context, state, Some(result))
}

/// The PostCSS preparation of an attempt under the prepared context rules. A Serve base attempt
/// prepares its unused context. A head attempt checks its guards in this order, because the
/// stale check records the probe key that a later lookup reads.
fn attempt_preparation(
    runtime: &Runtime,
    config: &ResolvedConfig,
    compiler: &dyn StylesheetPreparation,
    context: Option<&Arc<ContextLease>>,
) -> Option<PostcssPreparation> {
    let startup = runtime.bundle_capture == BundleCapture::Full && runtime.edit_plans.is_some();
    let lease = if runtime.serve_base() {
        context.filter(|lease| !lease.used.load(Ordering::Relaxed))
    } else if (startup || runtime.bundle_capture == BundleCapture::ServeEdit)
        && runtime.base.is_none()
        && runtime.head_styles.is_none()
    {
        context.filter(|lease| {
            !lease.used.load(Ordering::Relaxed)
                && !runtime.older_used_head_context(lease)
                && (startup || compiler.stale_postcss())
        })
    } else {
        None
    };
    lease.and_then(|lease| lease.prepare(config.modules.postcss_modules.iter().flatten()))
}
