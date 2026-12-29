//! Select module stylesheet roots and prune earlier stylesheet closures.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::render_sources::JavaScriptFolderGraph;
use mokly_catalogue::root_modules::RootModules;
use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::types::{StylesheetRoot, ViteRouteSetup, ViteStylesheetFolder};
use mokly_css::vite;
use mokly_sidecar::vite_folder_graph::ViteFolderGraph;

use crate::error::{RenderError, Result};
use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;
use crate::renderer_copies::RendererRoots;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheets;

pub(crate) struct ModuleRoots<'a> {
    pub(crate) names: GraphNames<'a>,
    pub(crate) modules: &'a BTreeMap<String, Vec<String>>,
    pub(crate) renderers: &'a RendererRoots,
    /// The PostCSS module of the owner part of each root.
    pub(crate) postcss: &'a PostcssOwners<'a>,
    pub(crate) entries: &'a [String],
    pub(crate) previews: &'a BTreeMap<String, String>,
    pub(crate) loaders: &'a BTreeMap<String, String>,
    pub(crate) vite: bool,
}

/// One module whose stylesheet imports are a root.
#[derive(Clone, Copy)]
pub(crate) struct ModuleRoot<'a> {
    /// The path of the root, which its route holds.
    pub(crate) path: &'a str,
    /// The name of the module in the graph, where the scan starts.
    pub(crate) name: &'a str,
}

impl<'a> ModuleRoot<'a> {
    /// A renderer or a preview, whose root has its graph name.
    pub(crate) fn named(name: &'a str) -> Self {
        Self { path: name, name }
    }
}

/// The delivered stylesheets of each renderer root, by its folder graph and module.
type Closures = BTreeMap<(Option<String>, String), DeliveryRecord>;

pub(crate) fn prepare_roots(
    compiler: &dyn ClassMapCompiler,
    inputs: ModuleRoots<'_>,
) -> Result<Vec<StylesheetRoot>> {
    let previews: BTreeSet<_> = inputs.previews.values().map(String::as_str).collect();
    let roots = scan(&inputs, &previews);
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
            let mut earlier = renderer_closure.into_owned();
            if let Some(preview_closure) = preview_closure {
                earlier.extend(preview_closure);
            }
            root.stylesheets.retain(|path| {
                let module = stylesheets::css_module(path, inputs.vite);
                !earlier.holds(path, module, |path| compiler.physical_path(path))
            });
            if !inputs.vite {
                root.excluded = earlier;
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
) -> Cow<'a, DeliveryRecord> {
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
        match closure(renderer) {
            Some(other) => files.intersect(other),
            None => return Cow::default(),
        }
    }
    Cow::Owned(files)
}

/// The stylesheets of an earlier root that later roots drop: those that its bundle
/// delivered. Vite inlines nested imports, so each plain stylesheet that a transform
/// reports also counts as delivered.
fn stylesheet_closure(
    compiler: &dyn ClassMapCompiler,
    root: &StylesheetRoot,
    vite: bool,
) -> Result<DeliveryRecord> {
    let bundle = match compiler.closure_bundle(root) {
        Ok(bundle) => bundle,
        Err(source) => return Err(RenderError::Css { source }),
    };
    let mut delivered = DeliveryRecord::of(&bundle, |path| compiler.physical_path(path));
    if vite {
        let nested = bundle
            .dependency_digests
            .keys()
            .filter(|path| vite::stylesheet(path) && !vite::css_module(path));
        delivered
            .files
            .extend(nested.map(|path| compiler.physical_path(path)));
    }
    Ok(delivered)
}

/// Scan the renderer roots first, then the preview roots, then the entry roots. Under
/// folder graphs, each graph scans its own roots, and the first graph that bundles a
/// copy of a renderer module delivers it at the module route. An entry root keeps the
/// path of its file, also when its graph names the module behind a symbolic link.
fn scan(inputs: &ModuleRoots<'_>, previews: &BTreeSet<&str>) -> Vec<StylesheetRoot> {
    if inputs.names.graphs.is_empty() {
        let modules = RootModules {
            modules: inputs.modules,
            names: inputs.names.roots,
        };
        return stylesheets::scan_roots(
            inputs.modules,
            inputs
                .renderers
                .copies
                .iter()
                .map(|copy| copy.module.as_str())
                .chain(previews.iter().copied())
                .map(ModuleRoot::named)
                .chain(entry_roots(inputs.entries, modules)),
            inputs.loaders,
            inputs.vite,
        );
    }
    let mut roots = Vec::new();
    let mut earlier = BTreeSet::new();
    for graph in inputs.names.graphs {
        let renderers = graph_renderers(inputs.renderers, graph);
        let previews: BTreeSet<_> = inputs
            .previews
            .iter()
            .filter(|(entry, _)| graph.roots.contains(*entry))
            .map(|(_, preview)| preview.as_str())
            .collect();
        let entries = inputs
            .entries
            .iter()
            .filter(|entry| graph.roots.contains(*entry));
        for mut root in stylesheets::scan_roots(
            &graph.modules,
            renderers
                .iter()
                .copied()
                .chain(previews)
                .map(ModuleRoot::named)
                .chain(entry_roots(entries, graph.root_names())),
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
    roots
}

/// The entry modules and stories files that a graph names.
fn entry_roots<'a>(
    entries: impl IntoIterator<Item = &'a String>,
    modules: RootModules<'a>,
) -> impl Iterator<Item = ModuleRoot<'a>> {
    entries.into_iter().filter_map(move |path| {
        let name = modules.name(path)?;
        Some(ModuleRoot { path, name })
    })
}

/// The setup that a graph name gives the route of its later renderer copies: the app
/// setup of a base folder, or else the merged setup of a Storybook folder.
fn route_setup(graph: &str) -> ViteRouteSetup {
    match ViteFolderGraph::app_setup_base(graph) {
        Some(base) => ViteRouteSetup::App(base.to_owned()),
        None => ViteRouteSetup::Storybook(graph.to_owned()),
    }
}

/// The renderer modules whose copies in a folder graph are roots.
fn graph_renderers<'a>(
    renderers: &'a RendererRoots,
    graph: &JavaScriptFolderGraph,
) -> BTreeSet<&'a str> {
    renderers
        .copies
        .iter()
        .filter(|copy| copy.folder.as_deref() == Some(graph.folder.as_str()))
        .map(|copy| copy.module.as_str())
        .collect()
}
