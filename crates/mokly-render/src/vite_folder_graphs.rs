//! Convert the sidecar's per-folder records into the core's render inputs.

use mokly_catalogue::render_sources::JavaScriptFolderGraph;
use mokly_sidecar::results;
use mokly_sidecar::vite_folder_graph::ViteRendererState;

use crate::bundle_attempt::selected_previews;
use crate::bundle_styles::BundleStyles;
use crate::render_environment::{class_digests, resolution};

pub(crate) fn graphs(result: &results::Bundle) -> Vec<JavaScriptFolderGraph> {
    let Some(vite) = &result.compiled.vite else {
        return Vec::new();
    };
    let previews = selected_previews(result);
    vite.folder_graphs
        .iter()
        .map(|graph| JavaScriptFolderGraph {
            folder: graph.folder.clone(),
            roots: graph.roots.iter().cloned().collect(),
            renderer: matches!(graph.renderer, ViteRendererState::Ready),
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
