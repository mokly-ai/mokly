//! Bundle inputs that every render input key of one side shares, without a source root.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use mokly_graph::render_inputs::preview_candidates;
use mokly_model::material::digest;
use mokly_sidecar::bundle_params::BundlePart;
use mokly_sidecar::methods::{Bundle, ModuleResolution};
use mokly_sidecar::results;
use serde::Serialize;

use crate::bundle_attempt::selected_previews;
use crate::source_paths::folder_bound;

/// The reserved logical prefix of installation metadata outside a side's source root.
const INSTALLED: &str = "node_modules/.mokly-roots/installed/";

/// Stylesheet path to its local-to-scoped CSS Modules class names.
pub(crate) type ClassMaps = BTreeMap<String, BTreeMap<String, String>>;

/// The render-key digests of one bundle, retained with its evaluated state.
#[derive(Clone, Debug, Default)]
pub(crate) struct RenderEnvironment {
    /// Bundle settings, selected installation, and resolved runtime packages.
    pub(crate) environment: String,
    /// Present resolution files by logical name without the installed-input prefix.
    pub(crate) resolution_digests: BTreeMap<String, String>,
    pub(crate) storybook_previews: BTreeMap<String, Option<String>>,
    /// Digests of Vite stylesheet inputs by preview module.
    pub(crate) preview_stylesheet_digests: BTreeMap<String, String>,
    /// Stylesheet path to the digest of its CSS Module bindings.
    pub(crate) class_map_digests: BTreeMap<String, String>,
    /// Package names of the resolved runtime packages.
    pub(crate) runtime_packages: BTreeSet<String>,
    /// Digest of the compiled program, or none without complete evidence of its inputs.
    pub(crate) program_digest: Option<String>,
}

/// Every bundle setting except the source root, the entry lists, and the evaluation.
#[derive(Serialize)]
struct Settings {
    /// The renderer of each part. The Storybook folder and the base folder of a
    /// part reach the keys through the folder graph, the setup digest, and the
    /// selected preview of each entry.
    parts: Vec<BundlePart>,
    #[serde(skip_serializing_if = "Option::is_none")]
    instance_name_props: Option<Vec<String>>,
    module_resolution: ModuleResolution,
    configuration_directory: String,
    repository_roots: Vec<String>,
    dependency_roots: Vec<String>,
    peers: BTreeMap<String, Option<String>>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    storybook_react: BTreeMap<String, String>,
}

/// Convert physical settings to names that are stable across equivalent checkouts.
struct PathMapper<'a> {
    working_root: &'a Path,
    cache_namespace: Option<&'a Path>,
    external: BTreeSet<String>,
}

impl<'a> PathMapper<'a> {
    fn new(working_root: &'a Path, cache_namespace: Option<&'a Path>) -> Self {
        Self {
            working_root,
            cache_namespace,
            external: BTreeSet::new(),
        }
    }

    fn map(&mut self, value: &str) -> String {
        let path = Path::new(value);
        if !path.is_absolute() {
            return value.to_owned();
        }
        if let Ok(relative) = path.strip_prefix(self.working_root) {
            return logical(relative, "");
        }
        if let Some(cache_namespace) = self.cache_namespace
            && let Ok(relative) = path.strip_prefix(cache_namespace)
        {
            return logical(relative, "cache:");
        }
        self.external.insert(value.to_owned());
        value.to_owned()
    }

    fn report_external(&self) {
        if !self.external.is_empty() {
            tracing::warn!(
                paths = ?self.external,
                "render environment contains absolute paths outside the working repository and comparison cache"
            );
        }
    }
}

fn logical(path: &Path, prefix: &str) -> String {
    let relative = path.to_string_lossy().replace('\\', "/");
    if relative.is_empty() {
        format!("{prefix}.")
    } else {
        format!("{prefix}{relative}")
    }
}

/// Derive the shared render-key inputs from one bundle request, its result, and its maps.
pub(crate) fn derive(
    params: &Bundle,
    result: &results::Bundle,
    maps: &ClassMaps,
    named_exports: &ClassMaps,
    working_root: &Path,
    cache_namespace: Option<&Path>,
) -> RenderEnvironment {
    let compiled = &result.compiled;
    let mut paths = PathMapper::new(working_root, cache_namespace);
    let settings = settings(params, result, &mut paths);
    paths.report_external();
    let storybook_previews = selected_previews(result);
    let mut resolution_digests = resolution(
        &compiled.metadata_inputs,
        &result.modules,
        &storybook_previews,
    );
    if let Some(env) = compiled
        .vite
        .as_ref()
        .and_then(|vite| vite.env_inputs.as_ref())
    {
        resolution_digests.extend(env.iter().filter(|input| input.render).filter_map(|input| {
            let name = input.name.strip_prefix(INSTALLED).unwrap_or(&input.name);
            input
                .digest
                .as_ref()
                .map(|digest| (name.into(), digest.clone()))
        }));
    }
    let class_map_digests = class_digests(maps, named_exports);
    let setup_digest = compiled
        .vite
        .as_ref()
        .and_then(|vite| vite.setup_digest.as_deref());
    let settings = match setup_digest {
        Some(digest) => serde_json::to_vec(&(&settings, digest)),
        None => serde_json::to_vec(&settings),
    }
    .expect("render environment settings contain only strings and string-keyed maps");
    RenderEnvironment {
        environment: digest(&settings),
        resolution_digests,
        storybook_previews,
        preview_stylesheet_digests: BTreeMap::new(),
        class_map_digests,
        runtime_packages: compiled.peers.keys().map(|peer| package(peer)).collect(),
        program_digest: None,
    }
}

pub(crate) fn class_digests(
    maps: &ClassMaps,
    named_exports: &ClassMaps,
) -> BTreeMap<String, String> {
    maps.iter()
        .map(|(path, map)| {
            let bytes = match named_exports.get(path) {
                Some(named) => serde_json::to_vec(&(map, named)),
                None => serde_json::to_vec(map),
            }
            .expect("CSS Module bindings contain only strings and string keys");
            (path.clone(), digest(&bytes))
        })
        .collect()
}

fn settings(params: &Bundle, result: &results::Bundle, paths: &mut PathMapper<'_>) -> Settings {
    let mut module_resolution = params.module_resolution.clone();
    module_resolution.dependency_root = module_resolution
        .dependency_root
        .as_deref()
        .map(|path| paths.map(path));
    module_resolution.package_roots = module_resolution
        .package_roots
        .iter()
        .map(|path| paths.map(path))
        .collect();
    module_resolution.aliases = module_resolution
        .aliases
        .iter()
        .map(|(alias, target)| (paths.map(alias), paths.map(target)))
        .collect();
    Settings {
        parts: params
            .parts
            .iter()
            .map(|part| BundlePart {
                renderer: part.renderer.as_deref().map(|path| paths.map(path)),
                storybook: None,
                dir: String::new(),
            })
            .collect(),
        instance_name_props: params.instance_name_props.clone(),
        module_resolution,
        configuration_directory: paths.map(&params.configuration_directory),
        repository_roots: params
            .repository_roots
            .iter()
            .map(|path| paths.map(path))
            .collect(),
        dependency_roots: result
            .compiled
            .dependency_roots
            .iter()
            .map(|path| paths.map(path))
            .collect(),
        peers: result
            .compiled
            .peers
            .iter()
            .map(|(name, path)| (name.clone(), path.as_deref().map(|path| paths.map(path))))
            .collect(),
        storybook_react: result
            .compiled
            .storybook_react
            .iter()
            .map(|(folder, file)| (folder.clone(), paths.map(file)))
            .collect(),
    }
}

/// The package of a runtime package specifier, such as `@emotion/server` for
/// `@emotion/server/create-instance`.
fn package(specifier: &str) -> String {
    let segments = if specifier.starts_with('@') { 2 } else { 1 };
    specifier
        .split('/')
        .take(segments)
        .collect::<Vec<_>>()
        .join("/")
}

/// Keep present resolution files under the names that both sides give them.
///
/// Omit a folder's candidates when its selected preview has a module closure.
pub(crate) fn resolution(
    inputs: &BTreeMap<String, Option<String>>,
    modules: &[results::Module],
    previews: &BTreeMap<String, Option<String>>,
) -> BTreeMap<String, String> {
    let graph: BTreeSet<_> = modules.iter().map(|module| module.path.as_str()).collect();
    let mut named = BTreeSet::new();
    for (folder, module) in previews {
        if module.as_deref().is_some_and(|file| graph.contains(file)) {
            named.extend(preview_candidates(folder));
        }
    }
    inputs
        .iter()
        .filter(|(name, _)| !named.contains(*name) && !folder_bound(name))
        .filter_map(|(name, value)| {
            let name = name.strip_prefix(INSTALLED).unwrap_or(name);
            value.as_ref().map(|value| (name.to_owned(), value.clone()))
        })
        .collect()
}

#[cfg(test)]
#[path = "_tests_/render_environment_tests.rs"]
mod render_environment_tests;

#[cfg(test)]
#[path = "_tests_/render_environment_support.rs"]
pub(crate) mod render_environment_support;

#[cfg(test)]
#[path = "_tests_/render_environment_paths_tests.rs"]
mod render_environment_paths_tests;
