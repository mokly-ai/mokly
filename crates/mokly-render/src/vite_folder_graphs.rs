//! Convert the sidecar's per-folder records into the core's render inputs.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::render_sources::{JavaScriptFolderGraph, RenderMethod, RenderSource};
use mokly_graph::delivery_inputs::RendererFolders;
use mokly_sidecar::results;
use mokly_sidecar::vite_folder_graph::ViteRendererState;

use crate::bundle_attempt::selected_previews;
use crate::bundle_styles::BundleStyles;
use crate::definition_handle;
use crate::render_environment::{class_digests, resolution};

/// The core record of each folder graph. `renderer` is the renderer module whose
/// routes and closure the core uses, and a graph has it when its deferred
/// import of that module compiled in the graph.
pub(crate) fn graphs(
    result: &results::Bundle,
    renderer: Option<&str>,
) -> Vec<JavaScriptFolderGraph> {
    let Some(vite) = &result.compiled.vite else {
        return Vec::new();
    };
    let previews = selected_previews(result);
    vite.folder_graphs
        .iter()
        .map(|graph| JavaScriptFolderGraph {
            folder: graph.folder.clone(),
            roots: graph.roots.iter().cloned().collect(),
            renderer: renderer.is_some_and(|renderer| {
                matches!(
                    graph.renderers.get(renderer),
                    Some(ViteRendererState::Ready)
                )
            }),
            modules: graph
                .module_graph
                .iter()
                .map(|module| (module.path.clone(), module.imports.clone()))
                .collect(),
            module_digests: graph
                .module_graph
                .iter()
                .map(|module| (module.path.clone(), module.digest.clone()))
                .collect(),
            resolution_digests: resolution(&graph.metadata_inputs, &graph.module_graph, &previews),
            class_map_digests: Default::default(),
            preview_stylesheet_digests: Default::default(),
            setup_digest: graph.setup_digest.clone(),
        })
        .collect()
}

pub(crate) fn include_styles(graphs: &mut [JavaScriptFolderGraph], styles: &BundleStyles) {
    for graph in graphs {
        if let Some(styles) = styles.folders.get(&graph.folder) {
            graph.resolution_digests.extend(styles.inputs.clone());
            graph
                .preview_stylesheet_digests
                .clone_from(&styles.preview_inputs);
            graph.class_map_digests = class_digests(&styles.maps, &styles.named_exports);
        }
    }
}

/// The exporting modules whose documents render with the catalogue renderer.
pub(crate) fn react_entries(entries: &BTreeMap<String, RenderSource>) -> BTreeSet<&str> {
    entries
        .values()
        .filter(|source| {
            matches!(
                source.method,
                RenderMethod::Screen | RenderMethod::Component
            )
        })
        .map(|source| definition_handle::split(&source.handle).0)
        .collect()
}

/// Map React modules to the same folder graphs that supply their renders.
pub(crate) fn renderer_folders(
    graphs: &[JavaScriptFolderGraph],
    react_entries: &BTreeSet<&str>,
) -> Option<RendererFolders> {
    (!graphs.is_empty()).then(|| RendererFolders {
        order: graphs.iter().map(|graph| graph.folder.clone()).collect(),
        by_module: graphs
            .iter()
            .flat_map(|graph| {
                graph
                    .roots
                    .iter()
                    .filter(|root| react_entries.contains(root.as_str()))
                    .map(|root| (root.clone(), graph.folder.clone()))
            })
            .collect(),
    })
}
