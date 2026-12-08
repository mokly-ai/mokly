//! Select module stylesheet roots and prune earlier stylesheet closures.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::render_sources::{FolderRenderer, JavaScriptFolderGraph};
use mokly_css::types::{StylesheetRoot, ViteStylesheetFolder};

use crate::error::{RenderError, Result};
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheets;

pub(crate) struct ModuleRoots<'a> {
    pub(crate) graphs: &'a [JavaScriptFolderGraph],
    pub(crate) modules: &'a BTreeMap<String, Vec<String>>,
    pub(crate) renderer: Option<&'a str>,
    pub(crate) entries: &'a [String],
    pub(crate) react_entries: &'a BTreeSet<&'a str>,
    pub(crate) previews: &'a BTreeMap<String, String>,
    pub(crate) loaders: &'a BTreeMap<String, String>,
    pub(crate) vite: bool,
}

pub(crate) fn prepare_roots(
    compiler: &dyn ClassMapCompiler,
    inputs: ModuleRoots<'_>,
) -> Result<Vec<StylesheetRoot>> {
    let previews: BTreeSet<_> = inputs.previews.values().map(String::as_str).collect();
    let roots = scan(&inputs, &previews);
    let mut renderer_closures = BTreeMap::<Option<String>, BTreeSet<String>>::new();
    let mut preview_closures: BTreeMap<(Option<String>, String), BTreeSet<String>> =
        BTreeMap::new();
    let mut prepared = Vec::with_capacity(roots.len());
    for mut root in roots {
        let is_renderer = Some(root.path.as_str()) == inputs.renderer;
        let is_preview = previews.contains(root.path.as_str());
        let folder = root
            .vite_folder
            .as_ref()
            .map(|folder| folder.path().to_owned());
        if !is_renderer {
            let renderer_closure = if inputs.graphs.is_empty()
                || (!is_preview && inputs.react_entries.contains(root.path.as_str()))
            {
                renderer_closures.get(&folder)
            } else {
                None
            };
            let preview_closure = inputs
                .previews
                .get(&root.path)
                .and_then(|preview| preview_closures.get(&(folder.clone(), preview.clone())));
            root.stylesheets.retain(|path| {
                !renderer_closure.is_some_and(|closure| closure.contains(path))
                    && !preview_closure.is_some_and(|closure| closure.contains(path))
            });
            if !inputs.vite {
                root.excluded
                    .extend(renderer_closure.into_iter().flatten().cloned());
                root.excluded
                    .extend(preview_closure.into_iter().flatten().cloned());
            }
        }
        if root.stylesheets.is_empty() && !is_preview {
            continue;
        }
        if is_renderer || is_preview {
            let closure = stylesheet_closure(compiler, &root, inputs.vite)?;
            if is_renderer {
                renderer_closures.insert(folder, closure);
            } else {
                preview_closures.insert((folder, root.path.clone()), closure);
            }
        }
        prepared.push(root);
    }
    Ok(prepared)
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

fn scan(inputs: &ModuleRoots<'_>, previews: &BTreeSet<&str>) -> Vec<StylesheetRoot> {
    if inputs.graphs.is_empty() {
        return stylesheets::scan_roots(
            inputs.modules,
            inputs
                .renderer
                .into_iter()
                .chain(previews.iter().copied())
                .chain(inputs.entries.iter().map(String::as_str)),
            inputs.loaders,
            inputs.vite,
        );
    }
    let mut roots = Vec::new();
    let mut earlier_renderer = false;
    for graph in inputs.graphs {
        let renderer = inputs.renderer.filter(|renderer| {
            graph.renderers.get(*renderer) == Some(&FolderRenderer::Ready)
                && graph
                    .roots
                    .iter()
                    .any(|root| inputs.react_entries.contains(root.as_str()))
        });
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
            renderer.into_iter().chain(previews).chain(entries),
            inputs.loaders,
            true,
        ) {
            let is_renderer = renderer == Some(root.path.as_str());
            if !is_renderer && inputs.renderer == Some(root.path.as_str()) {
                continue;
            }
            root.vite_folder = Some(if is_renderer && earlier_renderer {
                ViteStylesheetFolder::PrefixedRenderer(graph.folder.clone())
            } else {
                ViteStylesheetFolder::Standard(graph.folder.clone())
            });
            roots.push(root);
        }
        earlier_renderer |= renderer.is_some();
    }
    roots
}
