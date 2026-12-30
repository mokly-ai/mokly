//! Encode full-algorithm records and select current exporter and common-closure modes.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_catalogue::render_sources::{JavaScriptGeneration, RenderMethod, StoryRegistration};
use mokly_model::material::digest;
use serde_json::to_vec;

use crate::key::{NodeKind, key};
use crate::render_closure::{Parts, Records, closure};
use crate::render_exporters::Exporter;
use crate::render_inputs::{RenderInputs, preview_candidates};
use crate::render_module_records::{module_records, record_linked_names, runtime_manifest};

const OPAQUE: &str = "opaque";

/// The extra closure required by one exporting module.
#[derive(Clone, Copy)]
pub(crate) enum Common<'a> {
    /// Use the closure of the renderer of the module's part, if its part names one.
    Renderer(Option<&'a str>),
    /// Use the story's selected preview closure, if present.
    Preview(Option<&'a str>),
}

enum Preview {
    Absent,
    Named(String),
    Unnamed,
}

pub(crate) struct Prepared<'a> {
    pub(crate) records: Records<'a>,
    pub(crate) shared: String,
    /// The graph name of each module that exports a binding, by its path.
    exporters: BTreeMap<&'a str, &'a str>,
    /// The Storybook folder of each story module, from the part of its file.
    stories: BTreeMap<&'a str, Option<&'a str>>,
    previews: BTreeMap<&'a str, Preview>,
    /// The renderer of the part of each entry module, by the name that the graph gives
    /// it, or none when the graph does not name it.
    renderers: BTreeMap<&'a str, Option<&'a str>>,
}

impl<'a> Prepared<'a> {
    pub(crate) fn new(inputs: &RenderInputs<'a>, folder: &str) -> serde_json::Result<Self> {
        let generation = inputs.generation;
        let graph = &generation.modules;
        let roots = generation.root_names();
        let stories: BTreeMap<_, _> = inputs
            .entries
            .values()
            .filter(|source| source.method == RenderMethod::Story)
            .filter_map(|source| roots.handle(&source.handle))
            .map(|(module, _)| {
                let folder = inputs.storybook_folders.get(module).map(String::as_str);
                (module, folder)
            })
            .collect();
        let folders: BTreeSet<_> = inputs
            .storybook_folders
            .values()
            .map(String::as_str)
            .collect();
        let mut candidates = BTreeSet::new();
        let previews = folders
            .into_iter()
            .map(|folder| {
                let preview = match generation.storybook_previews.get(folder) {
                    Some(Some(path)) if graph.contains_key(path) => Preview::Named(path.clone()),
                    Some(_) => Preview::Unnamed,
                    None => Preview::Absent,
                };
                candidates.extend(preview_candidates(folder));
                (folder, preview)
            })
            .collect();
        let mut records = module_records(
            graph,
            &generation.value_imports,
            &generation.module_digests,
            &generation.class_map_digests,
            &generation.preview_stylesheet_digests,
            &generation.resolution_digests,
        )?;
        record_linked_names(&mut records, generation)?;
        let chained: BTreeSet<&String> = records.chains.values().flatten().collect();
        let shared: Vec<_> = generation
            .resolution_digests
            .iter()
            .filter(|(name, _)| {
                !chained.contains(name)
                    && !runtime_manifest(generation, name)
                    && !candidates.contains(*name)
            })
            .collect();
        let unattributed: Vec<_> = inputs
            .bindings
            .iter()
            .filter(|(handle, _)| generation.unattributed.contains(*handle))
            .map(|(handle, binding)| (handle, &binding.path, &binding.title))
            .collect();
        let shared = (&generation.environment, shared, unattributed);
        let shared_stories = story_bindings(&mut records, inputs, folder)?;
        let shared = digest(&if shared_stories.is_empty() {
            to_vec(&shared)?
        } else {
            to_vec(&(shared, shared_stories))?
        });
        let renderers = inputs
            .renderers
            .iter()
            .map(|(module, renderer)| {
                let named = generation
                    .root_modules
                    .get(renderer)
                    .map(String::as_str)
                    .filter(|name| graph.contains_key(*name));
                (module.as_str(), named)
            })
            .collect();
        let mut exporters = BTreeMap::new();
        for (handle, binding) in inputs.bindings {
            let exporter = roots.handle(handle);
            exporters.extend(exporter);
            let exporter = exporter.map(|(_, name)| name);
            let declarer = inputs
                .declarations
                .get(handle)
                .map(String::as_str)
                .filter(|module| Some(*module) != exporter && graph.contains_key(*module));
            if exporter.is_none() && declarer.is_none() {
                continue;
            }
            let encoded = to_vec(&(handle, &binding.path, &binding.title))?;
            for module in exporter.into_iter().chain(declarer) {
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
            previews,
            renderers,
        })
    }

    /// Each renderer closure is calculated once, even for the modules of several parts.
    pub(crate) fn named_renderers(&self) -> BTreeSet<&'a str> {
        self.renderers.values().copied().flatten().collect()
    }

    /// Each named preview closure is calculated once, even for several stories.
    pub(crate) fn named_previews(&self) -> impl Iterator<Item = &str> {
        self.previews.values().filter_map(|preview| match preview {
            Preview::Named(path) => Some(path.as_str()),
            _ => None,
        })
    }

    /// Current eligible exporters, selected directly into a caller's job vector.
    pub(crate) fn exporters(&self) -> impl Iterator<Item = Exporter<'_>> + '_ {
        self.exporters.iter().filter_map(|(&path, &name)| {
            let common = match self.stories.get(path) {
                Some(folder) => match folder.map(|folder| &self.previews[folder]) {
                    None | Some(Preview::Absent) => Common::Preview(None),
                    Some(Preview::Named(path)) => Common::Preview(Some(path)),
                    Some(Preview::Unnamed) => return None,
                },
                None => match self.renderers.get(path) {
                    Some(None) => return None,
                    renderer => Common::Renderer(renderer.copied().flatten()),
                },
            };
            Some(Exporter { path, name, common })
        })
    }
}

fn story_bindings<'a>(
    records: &mut Records<'a>,
    inputs: &RenderInputs<'a>,
    folder: &str,
) -> serde_json::Result<Vec<Vec<u8>>> {
    let generation = inputs.generation;
    let opaque: BTreeMap<_, _> = generation
        .story_registrations
        .iter()
        .filter(|story| story.identity == OPAQUE)
        .map(|story| {
            let graph = &generation.modules;
            let module = generation.root_names().handle(&story.handle);
            let module = module.map(|(_, name)| name);
            (
                &story.handle,
                story_identity(records, graph, module, &story.handle),
            )
        })
        .collect();
    let mut shared = Vec::new();
    for story in generation.story_registrations.iter() {
        let Some(binding) = inputs.bindings.get(&story.handle) else {
            continue;
        };
        let encoded = to_vec(&(
            "story",
            &story.handle,
            opaque.get(&story.handle).unwrap_or(&story.identity),
            &binding.path,
            &binding.title,
            story.content_slots,
        ))?;
        if story.modules.is_empty() {
            shared.push(encoded);
        } else if let Some(modules) = story.modules.get(folder) {
            let mut found = false;
            for module in modules {
                if let Some((path, _)) = inputs.generation.modules.get_key_value(module) {
                    records
                        .bindings
                        .entry(path)
                        .or_default()
                        .push(encoded.clone());
                    found = true;
                }
            }
            if !found {
                shared.push(encoded);
            }
        }
    }
    Ok(shared)
}

/// Resolve opaque identities against the owning graph before projecting folder inputs.
pub(crate) fn folder_story_registrations(
    generation: &JavaScriptGeneration,
) -> serde_json::Result<Option<Arc<[StoryRegistration]>>> {
    let opaque: Vec<_> = generation
        .story_registrations
        .iter()
        .enumerate()
        .filter(|(_, story)| story.identity == OPAQUE)
        .collect();
    let mut resolved = None;
    for graph in generation.folder_graphs.iter() {
        let owned: Vec<_> = opaque
            .iter()
            .filter_map(|&(index, story)| {
                let (path, name) = graph.root_names().handle(&story.handle)?;
                graph.roots.contains(path).then_some((index, story, name))
            })
            .collect();
        if owned.is_empty() {
            continue;
        }
        let records = module_records(
            &graph.modules,
            &graph.value_imports,
            &graph.module_digests,
            &graph.class_map_digests,
            &graph.preview_stylesheet_digests,
            &graph.resolution_digests,
        )?;
        let registrations = resolved.get_or_insert_with(|| generation.story_registrations.to_vec());
        for (index, story, module) in owned {
            registrations[index].identity =
                story_identity(&records, &graph.modules, Some(module), &story.handle);
        }
    }
    Ok(resolved.map(Into::into))
}

fn story_identity(
    records: &Records<'_>,
    graph: &BTreeMap<String, Vec<String>>,
    module: Option<&str>,
    handle: &str,
) -> String {
    let members = module.map_or_else(
        || graph.keys().cloned().collect(),
        |module| closure(graph, [module.to_owned()]),
    );
    let digest = records.parts(members).key(&Parts::empty(), "");
    key(
        NodeKind::RenderInputs,
        &[handle.as_bytes(), digest.0.as_bytes()],
    )
    .0
}
