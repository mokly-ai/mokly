//! Select the renderer stylesheet copy of each part, the copies that are stylesheet
//! roots, and the renderer closures that the other module roots drop.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::{SourceFile, SourceKind};
use mokly_catalogue::render_sources::FolderRenderer;
use mokly_graph::delivery_inputs::{RendererCopy, RendererLinks};
use mokly_model::catalogue::{EntryContent, ModelEntry};

use crate::error::{RenderError, Result};
use crate::graph_names::GraphNames;

/// The renderer copies that are module stylesheet roots, and the renderers whose
/// closures the entry module, stories file, and preview roots drop. Each renderer has
/// the name that its module graph gives it.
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
    /// or none when the graph of one of these parts has no renderer.
    pub(crate) previews: BTreeMap<String, Option<BTreeSet<String>>>,
}

impl RendererRoots {
    /// Collect the roots of `files`. Under folder graphs, `linked` gives the parts whose
    /// renderer stylesheet a document links, whose copies are roots. A linked renderer
    /// that did not compile in its graph fails with the message of its compile.
    pub(crate) fn new(
        config: &ResolvedConfig,
        files: &[SourceFile],
        names: GraphNames<'_>,
        linked: &BTreeSet<usize>,
    ) -> Result<Self> {
        for part in linked {
            if let Some(renderer) = config.part_renderer(*part)
                && let Some(graph) = names.part_graph(config, *part)
                && let Some(FolderRenderer::Failed { message }) = graph.renderers.get(renderer)
            {
                return Err(RenderError::Renderer {
                    message: message.clone(),
                });
            }
        }
        let parts: Vec<_> = (0..config.part_count())
            .map(|part| names.renderer_copy(config, part))
            .collect();
        let mut previews = BTreeMap::<String, Option<BTreeSet<String>>>::new();
        for (part, copy) in parts.iter().enumerate() {
            let Some(Some(preview)) = names.previews.get(&config.storybook_folder(part)) else {
                continue;
            };
            let renderers = previews
                .entry(preview.clone())
                .or_insert_with(|| Some(BTreeSet::new()));
            match copy {
                Some(copy) => {
                    if let Some(renderers) = renderers {
                        renderers.insert(copy.module.clone());
                    }
                }
                None => *renderers = None,
            }
        }
        Ok(Self {
            modules: config
                .modules
                .renderers
                .iter()
                .flatten()
                .flat_map(|renderer| names.names(renderer))
                .map(str::to_owned)
                .collect(),
            files: files
                .iter()
                .filter(|file| matches!(file.kind, SourceKind::Module | SourceKind::Stories))
                .filter_map(|file| {
                    let copy = parts[config.part_index_for_root(file.root_index)].as_ref()?;
                    Some((file.path.clone(), copy.module.clone()))
                })
                .collect(),
            copies: parts
                .into_iter()
                .enumerate()
                .filter(|(part, _)| names.graphs.is_empty() || linked.contains(part))
                .filter_map(|(_, copy)| copy)
                .collect(),
            previews,
        })
    }
}

/// The copy of the renderer stylesheet that the documents of each part link, and the
/// part of each React screen and component module.
pub(crate) fn links(
    config: &ResolvedConfig,
    files: &[SourceFile],
    react_entries: &BTreeSet<&str>,
    names: GraphNames<'_>,
) -> RendererLinks {
    RendererLinks {
        parts: (0..config.part_count())
            .map(|part| names.renderer_copy(config, part))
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

#[cfg(test)]
#[path = "_tests_/renderer_copies_tests.rs"]
mod renderer_copies_tests;
