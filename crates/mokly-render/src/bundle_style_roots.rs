//! Select module stylesheet roots and prune earlier stylesheet closures.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::render_sources::{FolderRenderer, JavaScriptFolderGraph};
use mokly_css::types::{StylesheetRoot, ViteRouteSetup, ViteStylesheetFolder};
use mokly_sidecar::vite_folder_graph::ViteFolderGraph;

use crate::error::{RenderError, Result};
use crate::postcss_owners::PostcssOwners;
use crate::renderer_copies::RendererRoots;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheets;

pub(crate) struct ModuleRoots<'a> {
    pub(crate) graphs: &'a [JavaScriptFolderGraph],
    pub(crate) modules: &'a BTreeMap<String, Vec<String>>,
    pub(crate) renderers: &'a RendererRoots,
    /// The PostCSS module of the owner part of each root.
    pub(crate) postcss: &'a PostcssOwners<'a>,
    pub(crate) entries: &'a [String],
    pub(crate) previews: &'a BTreeMap<String, String>,
    pub(crate) loaders: &'a BTreeMap<String, String>,
    pub(crate) vite: bool,
}

/// The stylesheet closure of each renderer root, by its folder graph and module.
type Closures = BTreeMap<(Option<String>, String), BTreeSet<String>>;

pub(crate) fn prepare_roots(
    compiler: &dyn ClassMapCompiler,
    inputs: ModuleRoots<'_>,
) -> Result<Vec<StylesheetRoot>> {
    let previews: BTreeSet<_> = inputs.previews.values().map(String::as_str).collect();
    let roots = scan(&inputs, &previews)?;
    let mut renderer_closures = Closures::new();
    let mut preview_closures = Closures::new();
    let mut prepared = Vec::with_capacity(roots.len());
    for mut root in roots {
        root.postcss = inputs.postcss.root(&root.path);
        let is_renderer = inputs.renderers.modules.contains(&root.path);
        let is_preview = previews.contains(root.path.as_str());
        let folder = root
            .vite_folder
            .as_ref()
            .and_then(ViteStylesheetFolder::graph)
            .map(str::to_owned);
        if !is_renderer {
            let renderer_closure = dropped_renderer_files(
                &inputs,
                &renderer_closures,
                &folder,
                &root.path,
                is_preview,
            );
            let preview_closure = inputs
                .previews
                .get(&root.path)
                .and_then(|preview| preview_closures.get(&(folder.clone(), preview.clone())));
            root.stylesheets.retain(|path| {
                !renderer_closure.contains(path)
                    && !preview_closure.is_some_and(|closure| closure.contains(path))
            });
            if !inputs.vite {
                root.excluded.extend(renderer_closure.iter().cloned());
                root.excluded
                    .extend(preview_closure.into_iter().flatten().cloned());
            }
        }
        if root.stylesheets.is_empty() && !is_preview {
            continue;
        }
        if is_renderer || is_preview {
            let closure = stylesheet_closure(compiler, &root, inputs.vite)?;
            let closures = if is_renderer {
                &mut renderer_closures
            } else {
                &mut preview_closures
            };
            closures.insert((folder, root.path.clone()), closure);
        }
        prepared.push(root);
    }
    Ok(prepared)
}

/// The renderer files that a root drops in its graph. An entry module or stories
/// file root drops the closure of the renderer of its own part. A preview root drops
/// the files that the closures of the renderers of all parts with its Storybook
/// folder hold, and nothing when one of these parts names no renderer.
fn dropped_renderer_files<'a>(
    inputs: &ModuleRoots<'_>,
    closures: &'a Closures,
    folder: &Option<String>,
    path: &str,
    preview: bool,
) -> Cow<'a, BTreeSet<String>> {
    let closure = |renderer: &String| closures.get(&(folder.clone(), renderer.clone()));
    if !preview {
        return inputs
            .renderers
            .files
            .get(path)
            .and_then(closure)
            .map_or_else(Cow::default, Cow::Borrowed);
    }
    let Some(Some(renderers)) = inputs.renderers.previews.get(path) else {
        return Cow::default();
    };
    let mut renderers = renderers.iter();
    let Some(mut files) = renderers.next().and_then(closure).cloned() else {
        return Cow::default();
    };
    for renderer in renderers {
        let other = closure(renderer);
        files.retain(|file| other.is_some_and(|other| other.contains(file)));
    }
    Cow::Owned(files)
}

fn stylesheet_closure(
    compiler: &dyn ClassMapCompiler,
    root: &StylesheetRoot,
    vite: bool,
) -> Result<BTreeSet<String>> {
    let bundle = match compiler.closure_bundle(root) {
        Ok(bundle) => bundle,
        Err(source) => return Err(RenderError::Css { source }),
    };
    let mut closure: BTreeSet<_> = bundle.inputs.into_keys().collect();
    if vite {
        closure.extend(bundle.dependency_digests.into_keys());
    }
    closure.retain(|path| {
        !stylesheets::css_module(path, vite) || bundle.css_modules.contains_key(path)
    });
    Ok(closure)
}

/// Scan the renderer roots first, then the preview roots, then the entry roots. Under
/// folder graphs, each graph scans its own roots, and the first graph that bundles a
/// copy of a renderer module delivers it at the module route.
fn scan(inputs: &ModuleRoots<'_>, previews: &BTreeSet<&str>) -> Result<Vec<StylesheetRoot>> {
    if inputs.graphs.is_empty() {
        return Ok(stylesheets::scan_roots(
            inputs.modules,
            inputs
                .renderers
                .copies
                .iter()
                .map(|copy| copy.module.as_str())
                .chain(previews.iter().copied())
                .chain(inputs.entries.iter().map(String::as_str)),
            inputs.loaders,
            inputs.vite,
        ));
    }
    let mut roots = Vec::new();
    let mut earlier = BTreeSet::new();
    for graph in inputs.graphs {
        let renderers = graph_renderers(inputs, graph)?;
        let previews: BTreeSet<_> = inputs
            .previews
            .iter()
            .filter(|(entry, _)| graph.roots.contains(*entry))
            .map(|(_, preview)| preview.as_str())
            .collect();
        let entries = inputs
            .entries
            .iter()
            .filter(|entry| graph.roots.contains(*entry))
            .map(String::as_str);
        for mut root in stylesheets::scan_roots(
            &graph.modules,
            renderers.iter().copied().chain(previews).chain(entries),
            inputs.loaders,
            true,
        ) {
            let is_renderer = renderers.contains(root.path.as_str());
            if !is_renderer && inputs.renderers.modules.contains(&root.path) {
                continue;
            }
            root.vite_folder = Some(if is_renderer && earlier.contains(root.path.as_str()) {
                ViteStylesheetFolder::PrefixedRenderer {
                    graph: graph.folder.clone(),
                    setup: route_setup(&graph.folder),
                }
            } else {
                ViteStylesheetFolder::Standard(graph.folder.clone())
            });
            roots.push(root);
        }
        earlier.extend(renderers);
    }
    Ok(roots)
}

/// The setup that a graph name gives the route of its later renderer copies: the app
/// setup of a base folder, or else the merged setup of a Storybook folder.
fn route_setup(graph: &str) -> ViteRouteSetup {
    match ViteFolderGraph::app_setup_base(graph) {
        Some(base) => ViteRouteSetup::App(base.to_owned()),
        None => ViteRouteSetup::Storybook(graph.to_owned()),
    }
}

/// The renderer modules whose copies in a folder graph are roots. A selected copy
/// that did not compile in its graph fails with the message of its compile.
fn graph_renderers<'a>(
    inputs: &ModuleRoots<'a>,
    graph: &JavaScriptFolderGraph,
) -> Result<BTreeSet<&'a str>> {
    let mut renderers = BTreeSet::new();
    for copy in &inputs.renderers.copies {
        if copy.folder.as_deref() != Some(graph.folder.as_str()) {
            continue;
        }
        match graph.renderers.get(&copy.module) {
            Some(FolderRenderer::Ready) => {
                renderers.insert(copy.module.as_str());
            }
            Some(FolderRenderer::Failed { message }) => {
                return Err(RenderError::Renderer {
                    message: message.clone(),
                });
            }
            None => {}
        }
    }
    Ok(renderers)
}
