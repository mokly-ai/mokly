//! Full calculations return worker results directly; edit calculations reuse completed facts.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

use mokly_catalogue::render_sources::{FolderRenderer, JavaScriptGeneration};

use crate::key::NodeKey;
use crate::render_closure::{Parts, closure};
use crate::render_exporters::{self, Exporter, Job};
use crate::render_inputs::{RenderInputs, RenderKeys};
use crate::render_preparation::{Common, Prepared, folder_story_registrations};
use crate::render_reuse::Facts;
use crate::workers::RenderWorkers;

/// Reuse evidence belongs only to Serve keys, with startup initialization deferred.
#[derive(Clone, Copy)]
pub(crate) enum Mode<'a> {
    /// Ordinary and historical full calculation, with no fact cell.
    Full,
    /// Full Serve startup calculation, with an empty fact cell.
    Deferred,
    /// Edit calculation with optional completed preceding facts.
    Reuse(Option<&'a RenderKeys>),
}

/// Only finished keys and optional current facts survive calculation.
pub(crate) struct Built {
    /// Current eligible exporters and their complete canonical keys.
    pub(crate) modules: BTreeMap<String, NodeKey>,
    /// An empty startup cell or completed current edit facts.
    pub(crate) reuse: Option<Box<OnceLock<Option<Facts>>>>,
}

/// Run full jobs directly or compare current facts with a completed predecessor.
pub(crate) fn build(
    inputs: &RenderInputs<'_>,
    workers: Option<&dyn RenderWorkers>,
    mode: Mode<'_>,
) -> serde_json::Result<Built> {
    if !inputs.generation.folder_graphs.is_empty() {
        if let Some(story_registrations) = folder_story_registrations(inputs.generation)? {
            let generation = JavaScriptGeneration {
                story_registrations,
                ..inputs.generation.clone()
            };
            return build_folders(
                &RenderInputs {
                    generation: &generation,
                    ..*inputs
                },
                workers,
            );
        }
        return build_folders(inputs, workers);
    }
    build_graph(inputs, workers, mode, "")
}

fn build_graph(
    inputs: &RenderInputs<'_>,
    workers: Option<&dyn RenderWorkers>,
    mode: Mode<'_>,
    folder: &str,
) -> serde_json::Result<Built> {
    let graph = &inputs.generation.modules;
    let prepared = Prepared::new(inputs, folder)?;
    let common = CommonParts::new(&prepared, graph);
    let Mode::Reuse(previous) = mode else {
        let jobs = prepared
            .exporters()
            .map(|exporter| common.job(&exporter))
            .collect::<Vec<_>>();
        tracing::Span::current().record("recomputed", jobs.len());
        tracing::Span::current().record("reused", 0);
        return Ok(Built {
            modules: render_exporters::build(
                graph,
                &prepared.records,
                &prepared.shared,
                jobs,
                workers,
            ),
            reuse: matches!(mode, Mode::Deferred).then(|| Box::new(OnceLock::new())),
        });
    };
    let facts = Facts::new(&prepared, &common.renderers, &common.previews)?;
    let reuse = previous
        .and_then(|keys| Some((keys, keys.completed_facts()?)))
        .filter(|(_, before)| facts.same_shared(before));
    let affected = reuse.map_or_else(BTreeSet::new, |(_, before)| facts.affected(before, graph));
    let mut modules = BTreeMap::new();
    let mut jobs = Vec::new();
    for exporter in prepared.exporters() {
        if let Some((previous, before)) = reuse
            && !affected.contains(exporter.name)
            && facts.same_exporter(before, &exporter)
            && let Some(key) = previous.keyed(exporter.path)
        {
            modules.insert(exporter.path.to_owned(), key.clone());
        } else {
            jobs.push(common.job(&exporter));
        }
    }
    tracing::Span::current().record("reused", modules.len());
    tracing::Span::current().record("recomputed", jobs.len());
    modules.extend(render_exporters::build(
        graph,
        &prepared.records,
        &prepared.shared,
        jobs,
        workers,
    ));
    Ok(Built {
        modules,
        reuse: Some(Box::new(OnceLock::from(Some(facts)))),
    })
}

fn build_folders(
    inputs: &RenderInputs<'_>,
    workers: Option<&dyn RenderWorkers>,
) -> serde_json::Result<Built> {
    let shared = inputs.generation;
    let mut modules = BTreeMap::new();
    // A graph names only its own roots, but it can also import the entries of other graphs.
    let names: BTreeMap<_, _> = shared
        .folder_graphs
        .iter()
        .flat_map(|graph| graph.root_modules.clone())
        .collect();
    for graph in shared.folder_graphs.iter() {
        let mut root_modules = names.clone();
        root_modules.extend(graph.root_modules.clone());
        let generation = JavaScriptGeneration {
            environment: format!(
                "{}:{}:{}",
                shared.environment, graph.folder, graph.setup_digest
            ),
            modules: graph.modules.clone(),
            value_imports: graph.value_imports.clone(),
            module_digests: graph.module_digests.clone(),
            resolution_digests: graph.resolution_digests.clone(),
            class_map_digests: graph.class_map_digests.clone(),
            preview_stylesheet_digests: graph.preview_stylesheet_digests.clone(),
            storybook_previews: shared.storybook_previews.clone(),
            root_modules,
            runtime_packages: shared.runtime_packages.clone(),
            unattributed: shared.unattributed.clone(),
            story_registrations: shared.story_registrations.clone(),
            persistence_identity: None,
            lease: None,
            id: String::new(),
            side: String::new(),
            program_digest: None,
            class_maps_digest: String::new(),
            css_context: String::new(),
            resolution_files: BTreeSet::new(),
            resolution_directories: BTreeMap::new(),
            template_folders: BTreeMap::new(),
            template_ways: BTreeMap::new(),
            passed_folders: BTreeSet::new(),
            resolution_roots: BTreeMap::new(),
            resolution_targets: BTreeMap::new(),
            imported_assets: BTreeSet::new(),
            folder_graphs: [].into(),
            plugin_sources: Vec::new(),
            package_imports: BTreeSet::new(),
            import_links: Vec::new(),
            linked_names: BTreeMap::new(),
        };
        let renderers: BTreeMap<_, _> = inputs
            .renderers
            .iter()
            .filter(|(_, renderer)| graph.renderers.get(*renderer) == Some(&FolderRenderer::Ready))
            .map(|(module, renderer)| (module.clone(), renderer.clone()))
            .collect();
        let scoped = RenderInputs {
            generation: &generation,
            renderers: &renderers,
            bindings: inputs.bindings,
            entries: inputs.entries,
            storybook_folders: inputs.storybook_folders,
            declarations: inputs.declarations,
        };
        let keys = build_graph(&scoped, workers, Mode::Full, &graph.folder)?;
        modules.extend(
            keys.modules
                .into_iter()
                .filter(|(path, _)| graph.roots.contains(path)),
        );
    }
    Ok(Built {
        modules,
        reuse: None,
    })
}

/// Recreate temporary full-algorithm records without scheduling an exporter job.
pub(crate) fn facts(inputs: &RenderInputs<'_>) -> serde_json::Result<Facts> {
    let prepared = Prepared::new(inputs, "")?;
    let common = CommonParts::new(&prepared, &inputs.generation.modules);
    Facts::new(&prepared, &common.renderers, &common.previews)
}

struct CommonParts<'a> {
    renderers: BTreeMap<&'a str, Parts<'a>>,
    previews: BTreeMap<&'a str, Parts<'a>>,
    empty: Parts<'a>,
}

impl<'a> CommonParts<'a> {
    fn new(prepared: &'a Prepared<'_>, graph: &BTreeMap<String, Vec<String>>) -> Self {
        let parts = |root: &str| prepared.records.parts(closure(graph, [root.to_owned()]));
        Self {
            renderers: prepared
                .named_renderers()
                .into_iter()
                .map(|root| (root, parts(root)))
                .collect(),
            previews: prepared
                .named_previews()
                .map(|root| (root, parts(root)))
                .collect(),
            empty: Parts::empty(),
        }
    }

    fn job<'b>(&'b self, exporter: &Exporter<'b>) -> Job<'b> {
        Job {
            path: exporter.path,
            name: exporter.name,
            common: self.get(exporter.common),
        }
    }

    fn get(&self, common: Common<'_>) -> &Parts<'a> {
        match common {
            Common::Renderer(Some(root)) => &self.renderers[root],
            Common::Preview(Some(root)) => &self.previews[root],
            Common::Renderer(None) | Common::Preview(None) => &self.empty,
        }
    }
}
