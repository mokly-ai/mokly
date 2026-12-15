//! Select the renderer stylesheet copy of each part, the copies that are stylesheet
//! roots, and the renderer closures that the other module roots drop.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::{SourceFile, SourceKind};
use mokly_catalogue::render_sources::JavaScriptFolderGraph;
use mokly_graph::delivery_inputs::{RendererCopy, RendererLinks};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_sidecar::vite_folder_graph::ViteFolderGraph;

/// The renderer copies that are module stylesheet roots, and the renderers whose
/// closures the entry module, stories file, and preview roots drop.
#[derive(Debug, Default)]
pub(crate) struct RendererRoots {
    /// The renderer module of each part, once each.
    pub(crate) modules: BTreeSet<String>,
    /// The copies that are roots: without folder graphs, each renderer module once,
    /// and under folder graphs, each copy that the stylesheet list selects.
    pub(crate) copies: BTreeSet<RendererCopy>,
    /// The renderer of the part of each entry module and stories file.
    pub(crate) files: BTreeMap<String, String>,
    /// The renderers of the parts whose Storybook folder selects each preview module,
    /// or none when one of these parts names no renderer.
    pub(crate) previews: BTreeMap<String, Option<BTreeSet<String>>>,
}

impl RendererRoots {
    /// Collect the roots of `files`. `selected` gives the selected preview module of
    /// each Storybook folder. Under folder graphs, `linked` gives the parts whose
    /// renderer stylesheet a document links, whose copies are roots.
    pub(crate) fn new(
        config: &ResolvedConfig,
        files: &[SourceFile],
        selected: &BTreeMap<String, Option<String>>,
        graphs: &[JavaScriptFolderGraph],
        linked: &BTreeSet<usize>,
    ) -> Self {
        let mut previews = BTreeMap::<String, Option<BTreeSet<String>>>::new();
        for part in 0..config.part_count() {
            let Some(Some(preview)) = selected.get(&config.storybook_folder(part)) else {
                continue;
            };
            let renderers = previews
                .entry(preview.clone())
                .or_insert_with(|| Some(BTreeSet::new()));
            match config.part_renderer(part) {
                Some(renderer) => {
                    if let Some(renderers) = renderers {
                        renderers.insert(renderer.to_owned());
                    }
                }
                None => *renderers = None,
            }
        }
        let copies = if graphs.is_empty() {
            (0..config.part_count())
                .filter_map(|part| copy(config, part, graphs))
                .collect()
        } else {
            linked
                .iter()
                .filter_map(|part| copy(config, *part, graphs))
                .collect()
        };
        Self {
            modules: config.modules.renderers.iter().flatten().cloned().collect(),
            copies,
            files: config.file_renderers(files),
            previews,
        }
    }
}

/// The copy of the renderer stylesheet that the documents of each part link, and the
/// part of each React screen and component module.
pub(crate) fn links(
    config: &ResolvedConfig,
    files: &[SourceFile],
    react_entries: &BTreeSet<&str>,
    graphs: &[JavaScriptFolderGraph],
) -> RendererLinks {
    RendererLinks {
        parts: (0..config.part_count())
            .map(|part| copy(config, part, graphs))
            .collect(),
        react_modules: files
            .iter()
            .filter(|file| file.kind == SourceKind::Module)
            .filter(|file| react_entries.contains(file.path.as_str()))
            .map(|file| {
                (
                    file.path.clone(),
                    config.part_index_for_root(file.root_index),
                )
            })
            .collect(),
    }
}

/// The parts whose renderer stylesheet a document links: the parts with a screen, a
/// component, or a story. A screen or component document links the stylesheet of its
/// own part, and each other part of its React content has a component of its own.
pub(crate) fn linked_parts(config: &ResolvedConfig, entries: &[ModelEntry]) -> BTreeSet<usize> {
    entries
        .iter()
        .filter(|entry| {
            matches!(
                entry.content,
                EntryContent::Screen { .. } | EntryContent::Component { .. }
            )
        })
        .map(|entry| config.part_index_for_root(entry.metadata.root_index))
        .collect()
}

/// The copy of the renderer stylesheet of a part: under folder graphs, the copy in the
/// graph of the part's setup, where the entries and the renderer of the part compile.
/// That is the graph of the part's Storybook folder, or, when that folder does not
/// exist, the graph of the app setup of the part's base folder.
fn copy(
    config: &ResolvedConfig,
    part: usize,
    graphs: &[JavaScriptFolderGraph],
) -> Option<RendererCopy> {
    let module = config.part_renderer(part)?.to_owned();
    let storybook = config.storybook_folder(part);
    let app = ViteFolderGraph::app_setup(&config.part_folder(part));
    let folder = graphs
        .iter()
        .find(|graph| graph.folder == storybook)
        .or_else(|| graphs.iter().find(|graph| graph.folder == app))
        .map(|graph| graph.folder.clone());
    Some(RendererCopy { module, folder })
}

#[cfg(test)]
#[path = "_tests_/renderer_copies_tests.rs"]
mod renderer_copies_tests;
