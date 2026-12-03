//! Encode full-algorithm records and select current exporter and common-closure modes.

use std::collections::{BTreeMap, BTreeSet, btree_map::Entry};
use std::iter;

use mokly_catalogue::render_sources::{JavaScriptGeneration, RenderMethod};
use mokly_model::material::digest;
use serde_json::to_vec;

use crate::render_closure::{Records, chain, handle_module};
use crate::render_inputs::{PREVIEWS, RenderInputs};

pub(crate) struct Prepared<'a> {
    pub(crate) records: Records<'a>,
    pub(crate) shared: String,
    exporters: BTreeSet<&'a str>,
    stories: BTreeSet<&'a str>,
    unnamed_renderer: bool,
    unnamed_preview: bool,
    pub(crate) renderer: Option<&'a str>,
    pub(crate) preview: Option<&'static str>,
}

impl<'a> Prepared<'a> {
    pub(crate) fn new(inputs: &RenderInputs<'a>) -> serde_json::Result<Self> {
        let generation = inputs.generation;
        let graph = &generation.modules;
        let stories: BTreeSet<_> = inputs
            .entries
            .values()
            .filter(|source| source.method == RenderMethod::Story)
            .filter_map(|source| handle_module(graph, &source.handle))
            .collect();
        let mut records = records(generation)?;
        let chained: BTreeSet<&String> = records.chains.values().flatten().collect();
        let shared: Vec<_> = generation
            .resolution_digests
            .iter()
            .filter(|(name, _)| {
                !chained.contains(name)
                    && !runtime_manifest(generation, name)
                    && !PREVIEWS.contains(&name.as_str())
            })
            .collect();
        let unattributed: Vec<_> = inputs
            .bindings
            .iter()
            .filter(|(handle, _)| generation.unattributed.contains(*handle))
            .map(|(handle, binding)| (handle, &binding.path, &binding.title))
            .collect();
        let shared = digest(&to_vec(&(&generation.environment, shared, unattributed))?);
        let unnamed_renderer = inputs
            .renderer
            .is_some_and(|renderer| !graph.contains_key(renderer));
        let unnamed_preview = PREVIEWS
            .iter()
            .any(|candidate| generation.resolution_digests.contains_key(*candidate));
        let mut exporters = BTreeSet::new();
        for (handle, binding) in inputs.bindings {
            let Some(exporter) = handle_module(graph, handle) else {
                continue;
            };
            exporters.insert(exporter);
            let declarer = inputs
                .declarations
                .get(handle)
                .map(String::as_str)
                .filter(|module| *module != exporter && graph.contains_key(*module));
            let encoded = to_vec(&(handle, &binding.path, &binding.title))?;
            for module in iter::once(exporter).chain(declarer) {
                records
                    .bindings
                    .entry(module)
                    .or_default()
                    .push(encoded.clone());
            }
        }
        Ok(Self {
            records,
            shared,
            exporters,
            stories,
            unnamed_renderer,
            unnamed_preview,
            renderer: inputs.renderer,
            preview: PREVIEWS
                .iter()
                .find(|candidate| graph.contains_key(**candidate))
                .copied(),
        })
    }

    /// Research-only dump of every render input record of one side.
    pub(crate) fn research_dump(
        &self,
        inputs: &RenderInputs<'_>,
        renderer: &crate::render_closure::Parts<'_>,
        preview: &crate::render_closure::Parts<'_>,
        keys: &BTreeMap<String, crate::key::NodeKey>,
    ) {
        if !crate::research_dump::enabled() {
            return;
        }
        let generation = inputs.generation;
        let graph = &generation.modules;
        let chained: BTreeSet<&String> = self.records.chains.values().flatten().collect();
        let shared_resolution: BTreeMap<_, _> = generation
            .resolution_digests
            .iter()
            .filter(|(name, _)| {
                !chained.contains(name)
                    && !runtime_manifest(generation, name)
                    && !PREVIEWS.contains(&name.as_str())
            })
            .collect();
        let unattributed: Vec<_> = inputs
            .bindings
            .iter()
            .filter(|(handle, _)| generation.unattributed.contains(*handle))
            .map(|(handle, binding)| serde_json::json!([handle, binding.path, binding.title]))
            .collect();
        let modules: BTreeMap<_, _> = self
            .records
            .modules
            .iter()
            .map(|(path, record)| (*path, String::from_utf8_lossy(record).into_owned()))
            .collect();
        let resolution: BTreeMap<_, _> = self
            .records
            .resolution
            .iter()
            .map(|(name, record)| (*name, String::from_utf8_lossy(record).into_owned()))
            .collect();
        let bindings: BTreeMap<_, Vec<String>> = self
            .records
            .bindings
            .iter()
            .map(|(module, records)| {
                (
                    *module,
                    records
                        .iter()
                        .map(|record| String::from_utf8_lossy(record).into_owned())
                        .collect(),
                )
            })
            .collect();
        let exporters: Vec<_> = self
            .exporters()
            .map(|(module, story)| {
                let common = if story { preview } else { renderer };
                let extra = crate::render_closure::additional(
                    graph,
                    [module.to_owned()],
                    &common.members,
                );
                serde_json::json!({
                    "module": module,
                    "story": story,
                    "extra": extra,
                    "key": keys.get(module).map(|key| key.0.clone()),
                })
            })
            .collect();
        crate::research_dump::write(
            "renderkeys",
            &serde_json::json!({
                "generationId": generation.id,
                "environment": generation.environment,
                "shared": self.shared,
                "sharedResolution": shared_resolution,
                "unattributed": unattributed,
                "renderer": self.renderer,
                "preview": self.preview,
                "unnamedRenderer": self.unnamed_renderer,
                "unnamedPreview": self.unnamed_preview,
                "exporterCount": self.exporters.len(),
                "rendererMembers": renderer.members,
                "previewMembers": preview.members,
                "modules": modules,
                "resolution": resolution,
                "bindings": bindings,
                "exporters": exporters,
                "moduleDigests": generation.module_digests,
                "classMapDigests": generation.class_map_digests,
                "resolutionDigests": generation.resolution_digests,
            }),
        );
    }

    /// Current eligible exporters, selected directly into a caller's job vector.
    pub(crate) fn exporters(&self) -> impl Iterator<Item = (&'a str, bool)> + '_ {
        self.exporters.iter().copied().filter_map(|module| {
            let story = self.stories.contains(module);
            (!(story && self.unnamed_preview || !story && self.unnamed_renderer))
                .then_some((module, story))
        })
    }
}

/// A non-React runtime manifest enters a key only through a consumed module chain.
fn runtime_manifest(generation: &JavaScriptGeneration, name: &str) -> bool {
    name.strip_suffix("/package.json").is_some_and(|directory| {
        generation
            .runtime_packages
            .iter()
            .filter(|package| package.as_str() != "react")
            .any(|package| {
                directory
                    .strip_suffix(package.as_str())
                    .is_some_and(dependency_root)
            })
    })
}

/// A dependency root is `node_modules` or one selected `.mokly-roots/{index}` root.
fn dependency_root(prefix: &str) -> bool {
    prefix.ends_with("node_modules/")
        || prefix
            .strip_suffix('/')
            .and_then(|prefix| prefix.rsplit_once("node_modules/.mokly-roots/"))
            .is_some_and(|(_, index)| !index.is_empty() && !index.contains('/'))
}

/// Encode every module and resolution record once, including explicit missing imports.
fn records(generation: &JavaScriptGeneration) -> serde_json::Result<Records<'_>> {
    let mut modules = BTreeMap::new();
    for (path, imports) in &generation.modules {
        let content = if path.ends_with(".module.css") {
            generation.class_map_digests.get(path)
        } else if path.ends_with(".css") {
            None
        } else {
            generation.module_digests.get(path).and_then(Option::as_ref)
        };
        let record = digest(&to_vec(&(path, imports, content))?);
        modules.insert(path.as_str(), to_vec(&(path, Some(record)))?);
    }
    for path in generation.modules.values().flatten() {
        if let Entry::Vacant(entry) = modules.entry(path.as_str()) {
            entry.insert(to_vec(&(path, Option::<&str>::None))?);
        }
    }
    let resolution = generation
        .resolution_digests
        .iter()
        .map(|(name, value)| Ok((name.as_str(), to_vec(&(name, value))?)))
        .collect::<serde_json::Result<_>>()?;
    let chains = generation
        .modules
        .keys()
        .map(|path| (path.as_str(), chain(path)))
        .collect();
    Ok(Records {
        modules,
        resolution,
        chains,
        bindings: BTreeMap::new(),
    })
}
