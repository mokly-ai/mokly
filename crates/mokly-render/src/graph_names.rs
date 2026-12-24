//! The names that the module graphs of a generation give its previews and root modules.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::render_sources::{FolderRenderer, JavaScriptFolderGraph};
use mokly_graph::delivery_inputs::RendererCopy;
use mokly_sidecar::vite_folder_graph::ViteFolderGraph;

/// The records of a generation that name the modules of its graphs. A module under a
/// selected dependency root has another name there than in the configuration.
#[derive(Clone, Copy)]
pub(crate) struct GraphNames<'a> {
    /// The selected preview module of each Storybook folder.
    pub(crate) previews: &'a BTreeMap<String, Option<String>>,
    /// The name of each root module without folder graphs, by its repository path.
    pub(crate) roots: &'a BTreeMap<String, String>,
    pub(crate) graphs: &'a [JavaScriptFolderGraph],
}

impl<'a> GraphNames<'a> {
    /// Every name that a graph gives a configured module.
    pub(crate) fn names(&self, module: &str) -> BTreeSet<&'a str> {
        self.graphs
            .iter()
            .map(|graph| &graph.root_modules)
            .chain([self.roots])
            .filter_map(|roots| roots.get(module).map(String::as_str))
            .collect()
    }

    /// The graph of the setup of a part, where the entries and the renderer of the part
    /// compile. That is the graph of the part's Storybook folder, or, when that folder
    /// does not exist, the graph of the app setup of the part's base folder.
    pub(crate) fn part_graph(
        &self,
        config: &ResolvedConfig,
        part: usize,
    ) -> Option<&'a JavaScriptFolderGraph> {
        let storybook = config.storybook_folder(part);
        let app = ViteFolderGraph::app_setup(&config.part_folder(part));
        self.graphs
            .iter()
            .find(|graph| graph.folder == storybook)
            .or_else(|| self.graphs.iter().find(|graph| graph.folder == app))
    }

    /// The copy of the renderer stylesheet of a part: under folder graphs, the copy in
    /// the graph of the part's setup. There is none when that graph does not name the
    /// renderer or did not compile it.
    pub(crate) fn renderer_copy(
        &self,
        config: &ResolvedConfig,
        part: usize,
    ) -> Option<RendererCopy> {
        let renderer = config.part_renderer(part)?;
        let (names, folder) = if self.graphs.is_empty() {
            (self.roots, None)
        } else {
            let graph = self.part_graph(config, part)?;
            if graph.renderers.get(renderer) != Some(&FolderRenderer::Ready) {
                return None;
            }
            (&graph.root_modules, Some(graph.folder.clone()))
        };
        Some(RendererCopy {
            module: names.get(renderer)?.clone(),
            folder,
        })
    }
}
