//! Prepare the module stylesheet roots of a generation and the inputs of their links.

use std::collections::BTreeMap;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_css::types::StylesheetRoot;
use mokly_graph::delivery_inputs::RendererLinks;

use crate::bundle_style_roots::{ModuleRoots, prepare_roots};
use crate::error::Result;
use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;
use crate::renderer_copies::{self, RendererRoots};
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::{bundle_attempt, definition_handle, vite_folder_graphs};

/// The module stylesheet roots of a generation and the inputs of their links.
pub(crate) struct ModuleStyles {
    /// The renderer, preview, and entry module roots.
    pub(crate) roots: Vec<StylesheetRoot>,
    /// The renderer stylesheet of each part and the part of each React module.
    pub(crate) renderer_links: RendererLinks,
    /// Each stories file and its selected preview module.
    pub(crate) story_previews: BTreeMap<String, String>,
    /// Each JavaScript definition path and its exporting entry module.
    pub(crate) entry_modules: BTreeMap<String, String>,
}

/// Select the module roots of the catalogue's generation. A renderer copy that a
/// document links and that did not compile in its graph fails.
pub(crate) fn prepare(
    compiler: &dyn ClassMapCompiler,
    config: &ResolvedConfig,
    catalogue: &PreparedCatalogue,
    generation: &JavaScriptGeneration,
    loaders: &BTreeMap<String, String>,
    vite: bool,
) -> Result<ModuleStyles> {
    let entry_modules: BTreeMap<_, _> = catalogue
        .javascript
        .entries
        .iter()
        .map(|(path, source)| {
            (
                path.clone(),
                definition_handle::split(&source.handle).0.to_owned(),
            )
        })
        .collect();
    let modules: Vec<_> = entry_modules.values().cloned().collect();
    let files = &catalogue.inventory.files;
    let story_previews = bundle_attempt::story_previews(
        &generation.storybook_previews,
        &generation.modules,
        &config.storybook_folders(files),
    );
    let names = GraphNames {
        previews: &generation.storybook_previews,
        roots: &generation.root_modules,
        graphs: &generation.folder_graphs,
    };
    let renderers = RendererRoots::new(
        config,
        files,
        names,
        &renderer_copies::linked_parts(config, &catalogue.model.entries),
    )?;
    let roots = prepare_roots(
        compiler,
        ModuleRoots {
            modules: &generation.modules,
            graphs: &generation.folder_graphs,
            renderers: &renderers,
            postcss: &PostcssOwners::new(config, files, names),
            entries: &modules,
            previews: &story_previews,
            loaders,
            vite,
        },
    )?;
    Ok(ModuleStyles {
        roots,
        renderer_links: renderer_copies::links(
            config,
            files,
            &vite_folder_graphs::react_entries(&catalogue.javascript.entries),
            names,
        ),
        story_previews,
        entry_modules,
    })
}
