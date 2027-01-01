//! Bundle requests retain every epoch while source stamps track equivalent compilations.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Weak};

use mokly_model::storybook::StorybookEntry;
use mokly_sidecar::bundle_outcomes::CacheOutcome;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::{Bundle, BundleCapture, BundleRequest, Call, Describe};
use mokly_sidecar::postcss_preparation::PostcssPreparation;
use mokly_sidecar::results;

use crate::bundle::BundleState;
use crate::changed_layouts::{self, LayoutRequest};
use crate::error::{RenderError, Result};
use crate::input_stamp::InputStamp;
use crate::leases::BundleEpoch;
use crate::plan_inputs;
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::template_lookups::TemplateLookup;

/// Request a bundle and immediately own its returned lifetime epoch.
pub(crate) fn request(
    runtime: &Runtime,
    params: &Bundle,
    preparation: Option<PostcssPreparation>,
) -> Result<(results::Bundle, BundleEpoch)> {
    let span = tracing::info_span!(
        "catalogue.bundle",
        status = "error",
        cache = tracing::field::Empty
    );
    let _scope = span.enter();
    let layouts = runtime.changed_layouts.as_deref();
    let result = runtime.pool.request(Call::Bundle(BundleRequest {
        preparation,
        plan: plan_inputs::edit(runtime, params),
        params: params.clone(),
        capture: Some(runtime.bundle_capture),
        end_service: runtime.end_service,
        expected_writes: layouts.map(|layouts| layouts.expected(&LayoutRequest::Bundle)),
        main_folders: None,
    }));
    let result = result.map_err(|source| changed_layouts::bundle_failure(layouts, source));
    let mut result = result?.into_bundle();
    span.record(
        "cache",
        result.cache.unwrap_or(CacheOutcome::Unavailable).as_str(),
    );
    span.record("status", "ok");
    changed_layouts::settle_bundle(layouts, &mut result);
    if runtime.bundle_capture == BundleCapture::Full
        && let Some(records) = &runtime.edit_plans
        && let Some(plan) = &result.plan
        && !result.compiled.toolchain.is_empty()
    {
        records
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(params, plan.clone(), result.compiled.reuse_evidence.clone());
    }
    if let (Some(links), Some(vite)) = (&runtime.folder_links, &result.compiled.vite) {
        let folders = vite.storybook_setups.keys();
        let root = Path::new(&params.source_root);
        links.record(root, folders, &vite.storybook_links);
    }
    let epoch = BundleEpoch {
        number: result.epoch,
        id: result.generation.clone(),
        pool: runtime.pool.clone(),
    };
    Ok((result, epoch))
}

/// Evaluate a generation, and read its definitions.
pub(crate) fn describe_generation(
    runtime: &Runtime,
    generation: &str,
    storybook_entries: &BTreeMap<String, Arc<Vec<StorybookEntry>>>,
) -> Result<Definitions> {
    match runtime.pool.request(Call::Describe(Describe {
        generation: generation.into(),
        storybook_entries: storybook_entries.clone(),
    })) {
        Ok(result) => Ok(result.into_definitions()),
        Err(source) => Err(RenderError::Sidecar { source }),
    }
}

/// Apply disk publication when the core serves a retained state directly.
pub(crate) fn served(runtime: &Runtime, epoch: &BundleEpoch) {
    if runtime.bundle_capture == BundleCapture::Full {
        runtime.pool.served_generation(&epoch.id, epoch.number);
    }
}
/// Find a retained evaluated state without extending the registry lifetime.
pub(crate) fn existing(runtime: &Runtime, id: &str) -> Option<Arc<BundleState>> {
    runtime
        .bundles
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&format!("generation:{id}"))
        .and_then(Weak::upgrade)
}
/// Keep weak lookup entries for the latest equivalent compilation stamp.
pub(crate) fn remember(runtime: &Runtime, bundle: &Arc<BundleState>) {
    let mut bundles = runtime.bundles.lock().unwrap_or_else(|e| e.into_inner());
    bundles.retain(|_, value| value.strong_count() > 0);
    bundles.insert(bundle.settings.clone(), Arc::downgrade(bundle));
    bundles.insert(
        format!("generation:{}", bundle.lease.id()),
        Arc::downgrade(bundle),
    );
}
/// Retain one module graph outside the compiled program payload.
pub(crate) fn modules(result: &results::Bundle) -> BTreeMap<String, Vec<String>> {
    result
        .modules
        .iter()
        .map(|module| (module.path.clone(), module.imports.clone()))
        .collect()
}

/// The stylesheets that each module imports for a value.
pub(crate) fn value_imports(modules: &[results::Module]) -> BTreeMap<String, BTreeSet<String>> {
    modules
        .iter()
        .filter_map(|module| {
            let values = module.value_imports.as_ref()?;
            Some((module.path.clone(), values.iter().cloned().collect()))
        })
        .collect()
}

/// The files that plugins of the Vite setups read into modules.
pub(crate) fn plugin_sources(result: &results::Bundle) -> Vec<String> {
    result
        .compiled
        .vite
        .as_ref()
        .map_or_else(Vec::new, |vite| vite.plugin_sources.clone())
}

/// The places where a file can give a missing import of a failed renderer a target.
pub(crate) fn missing_places(result: &results::Bundle) -> FailedLookups {
    let vite = result.compiled.vite.as_ref();
    vite.map_or_else(FailedLookups::new, |vite| vite.missing_places.clone())
}

pub(crate) fn selected_previews(result: &results::Bundle) -> BTreeMap<String, Option<String>> {
    result
        .compiled
        .storybook_previews
        .iter()
        .filter_map(|(folder, preview)| {
            let selected = preview.selected.as_ref()?;
            Some((folder.clone(), selected.module.clone()))
        })
        .collect()
}

pub(crate) fn story_previews(
    selected: &BTreeMap<String, Option<String>>,
    modules: &BTreeMap<String, Vec<String>>,
    folders: &BTreeMap<String, String>,
) -> BTreeMap<String, String> {
    folders
        .iter()
        .filter_map(|(story, folder)| {
            let module = selected.get(folder)?.as_ref()?;
            modules
                .contains_key(module)
                .then(|| (story.clone(), module.clone()))
        })
        .collect()
}

/// Capture every compiler digest and direct directory membership. A stylesheet that no
/// module imports for a value has its own record.
pub(crate) fn stamp(result: &results::Bundle, repository: &Path) -> InputStamp {
    let mut stamp = InputStamp::default();
    let compiled = &result.compiled;
    for preview in compiled.storybook_previews.values() {
        for path in &preview.absent {
            stamp.previews.insert(repository.join(path), None);
        }
        if let Some(selected) = &preview.selected {
            stamp.previews.insert(
                repository.join(&selected.path),
                Some(repository.join(&selected.file)),
            );
        }
    }
    if let Some(vite) = &compiled.vite {
        if let Some(env) = &vite.env_inputs {
            stamp.vite_env.extend(env.iter().cloned());
        }
        stamp
            .storybook_setups
            .extend(vite.storybook_setups.iter().map(|(path, folder)| {
                (
                    repository.join(path),
                    folder.as_ref().map(|folder| repository.join(folder)),
                )
            }));
    }
    stamp
        .memberships
        .extend(compiled.metadata_directories.iter().map(|(path, names)| {
            (
                repository.join(path),
                Some(names.iter().map(PathBuf::from).collect()),
            )
        }));
    stamp.templates = compiled
        .template_imports
        .iter()
        .map(|import| TemplateLookup::new(import, repository))
        .collect();
    let starts = compiled.template_starts.iter();
    stamp.template_starts = starts
        .map(|(path, real)| (path.into(), real.into()))
        .collect();
    stamp.files.extend(
        compiled
            .metadata_inputs
            .iter()
            .map(|(path, hash)| (repository.join(path), hash.clone())),
    );
    let values: BTreeSet<_> = result
        .modules
        .iter()
        .flat_map(|module| module.value_imports.iter().flatten())
        .collect();
    for module in result
        .modules
        .iter()
        .filter(|module| !module.path.ends_with(".css") || values.contains(&module.path))
    {
        stamp
            .files
            .insert(repository.join(&module.path), module.digest.clone());
    }
    stamp
}

/// Record the dependency usage of the module graph of a bundle result.
pub(crate) fn record_usage(runtime: &Runtime, side: &SideInputs, result: &results::Bundle) {
    for directory in result.unmapped_dependency_directories.iter().flatten() {
        runtime.dependency_usage.unmapped(directory);
    }
    for module in result.modules.iter() {
        runtime
            .dependency_usage
            .record(&side.dependency_aliases, &module.path);
    }
}

#[cfg(test)]
#[path = "_tests_/bundle_trace_tests.rs"]
mod bundle_trace_tests;

#[cfg(test)]
#[path = "_tests_/bundle_plan_support.rs"]
mod bundle_plan_support;

#[cfg(test)]
#[path = "_tests_/bundle_plan_tests.rs"]
mod bundle_plan_tests;

#[cfg(test)]
#[path = "_tests_/bundle_plan_bound_tests.rs"]
mod bundle_plan_bound_tests;

#[cfg(test)]
#[path = "_tests_/bundle_plan_candidate_tests.rs"]
mod bundle_plan_candidate_tests;

#[cfg(test)]
#[path = "_tests_/bundle_plan_threads_tests.rs"]
mod bundle_plan_threads_tests;

#[cfg(test)]
#[path = "_tests_/bundle_preparation_support.rs"]
mod bundle_preparation_support;

#[cfg(test)]
#[path = "_tests_/bundle_preparation_tests.rs"]
mod bundle_preparation_tests;

#[cfg(test)]
#[path = "_tests_/base_preparation_tests.rs"]
mod base_preparation_tests;

#[cfg(test)]
#[path = "_tests_/bundle_end_service_tests.rs"]
mod bundle_end_service_tests;
