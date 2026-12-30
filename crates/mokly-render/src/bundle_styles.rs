//! Prepare CSS Modules before evaluation and retain Vite's stylesheet render inputs.

use std::collections::{BTreeMap, BTreeSet};
use std::thread;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::types::{
    Bundle as CssBundle, StylesheetBundler, StylesheetRoot, ViteStylesheetFolder,
};
use mokly_graph::delivery_inputs::DeclaredStylesheets;
use mokly_model::material::digest;
use mokly_sidecar::methods::Bundle;
use mokly_sidecar::vite_css::ViteCssModuleMaps;

use crate::bundle_style_roots::{ModuleRoots, prepare_roots};
use crate::error::{RenderError, Result};
use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;
use crate::render_environment::ClassMaps;
use crate::renderer_copies::RendererRoots;
use crate::source_paths::folder_bound;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheets;

#[derive(Default)]
pub(crate) struct BundleStyles {
    pub(crate) maps: ClassMaps,
    pub(crate) named_exports: ClassMaps,
    pub(crate) inputs: BTreeMap<String, String>,
    pub(crate) preview_inputs: BTreeMap<String, String>,
    pub(crate) folders: BTreeMap<String, BundleStyles>,
}

/// The import edges of one compiled graph.
#[derive(Clone, Copy)]
pub(crate) struct ModuleGraph<'a> {
    /// Each module and its ordered imports.
    modules: &'a BTreeMap<String, Vec<String>>,
    /// The stylesheets that each module imports for a value.
    value_imports: &'a BTreeMap<String, BTreeSet<String>>,
}

impl<'a> ModuleGraph<'a> {
    pub(crate) fn new(
        modules: &'a BTreeMap<String, Vec<String>>,
        value_imports: &'a BTreeMap<String, BTreeSet<String>>,
    ) -> Self {
        Self {
            modules,
            value_imports,
        }
    }

    /// Whether every import of a stylesheet gives a value.
    fn value_only(&self, path: &str) -> bool {
        self.value_imports
            .values()
            .any(|values| values.contains(path))
            && !self
                .modules
                .values()
                .flatten()
                .any(|imported| imported == path)
    }
}

enum InputScope<'a> {
    Ignore,
    Shared,
    /// Keep the setup inputs. Linked stylesheet output covers dependencies of the stylesheet.
    FolderSetup,
    Preview(&'a str),
}

impl BundleStyles {
    pub(crate) fn fingerprint(&self) -> String {
        let bytes = if !self.preview_inputs.is_empty() {
            serde_json::to_vec(&(
                &self.maps,
                &self.named_exports,
                &self.inputs,
                &self.preview_inputs,
            ))
        } else if self.inputs.is_empty() && self.named_exports.is_empty() {
            serde_json::to_vec(&self.maps)
        } else {
            serde_json::to_vec(&(&self.maps, &self.named_exports, &self.inputs))
        }
        .expect("CSS Modules maps and input digests contain only strings and string-keyed maps");
        let single = digest(&bytes);
        if self.folders.is_empty() {
            single
        } else {
            let folders = self
                .folders
                .iter()
                .map(|(folder, styles)| (folder, styles.fingerprint()))
                .collect::<Vec<_>>();
            digest(format!("{single}:{folders:?}").as_bytes())
        }
    }

    pub(crate) fn folder_maps(&self) -> BTreeMap<String, ViteCssModuleMaps> {
        self.folders
            .iter()
            .map(|(folder, styles)| {
                (
                    folder.clone(),
                    ViteCssModuleMaps {
                        class_maps: styles.maps.clone(),
                        named_exports: styles.named_exports.clone(),
                    },
                )
            })
            .collect()
    }

    fn for_folder(&mut self, folder: Option<&str>) -> &mut Self {
        match folder {
            Some(folder) => self.folders.entry(folder.into()).or_default(),
            None => self,
        }
    }

    fn add(&mut self, bundle: CssBundle, scope: InputScope<'_>) {
        self.maps.extend(bundle.css_modules);
        self.named_exports.extend(bundle.css_module_named_exports);
        let inputs = bundle
            .read_evidence
            .inputs
            .into_iter()
            .filter(|(path, _)| {
                !folder_bound(path)
                    && (!matches!(scope, InputScope::FolderSetup)
                        || !bundle.dependency_digests.contains_key(path))
            })
            .map(|(path, versions)| {
                let hash = digest(format!("{versions:?}").as_bytes());
                (path, hash)
            });
        match scope {
            InputScope::Ignore => {}
            InputScope::Shared | InputScope::FolderSetup => self.inputs.extend(inputs),
            InputScope::Preview(preview) => {
                let inputs = inputs.collect::<BTreeMap<_, _>>();
                let encoded = serde_json::to_vec(&inputs)
                    .expect("stylesheet input digests contain only strings and string keys");
                self.preview_inputs.insert(preview.into(), digest(&encoded));
            }
        }
    }
}

pub(crate) fn local_input_digest(
    compiler: &dyn StylesheetBundler,
    config: &ResolvedConfig,
    declarations: &BTreeMap<String, DeclaredStylesheets>,
) -> Result<Option<String>> {
    let mut styles = BundleStyles::default();
    for root in mokly_graph::styles::local_roots(config, declarations).values() {
        match compiler.bundle(root) {
            Ok(bundle) => styles.add(bundle, InputScope::Shared),
            Err(source) => return Err(RenderError::Css { source }),
        }
    }
    Ok((!styles.inputs.is_empty()).then(|| styles.fingerprint()))
}

/// Prepare the CSS Modules of a bundle. `renderers` gives the renderer roots of the
/// bundle and the renderer closures that its other roots drop, and `postcss` the
/// PostCSS module of the owner part of each root.
pub(crate) fn prepare(
    compiler: &dyn ClassMapCompiler,
    graph: ModuleGraph<'_>,
    names: GraphNames<'_>,
    params: &Bundle,
    renderers: &RendererRoots,
    previews: &BTreeMap<String, String>,
    postcss: &PostcssOwners<'_>,
) -> Result<BundleStyles> {
    let entries: Vec<_> = params
        .entry_files
        .iter()
        .chain(&params.stories_files)
        .cloned()
        .collect();
    let loaders = &params.module_resolution.loaders;
    let roots = prepare_roots(
        compiler,
        ModuleRoots {
            modules: graph.modules,
            names,
            renderers,
            postcss,
            entries: &entries,
            previews,
            loaders,
            vite: params.vite,
        },
    )?;
    let mut styles = BundleStyles::default();
    if params.vite {
        let preview_paths: BTreeSet<_> = previews.values().map(String::as_str).collect();
        for root in roots {
            let preview = (!renderers.modules.contains(&root.path)
                && preview_paths.contains(root.path.as_str()))
            .then_some(root.path.as_str());
            let folder = root
                .vite_folder
                .as_ref()
                .and_then(ViteStylesheetFolder::graph);
            let scope = match (preview, folder) {
                (Some(preview), _) => InputScope::Preview(preview),
                (None, Some(_)) => InputScope::FolderSetup,
                (None, None) => InputScope::Shared,
            };
            match compiler.bundle(&root) {
                Ok(bundle) => styles.for_folder(folder).add(bundle, scope),
                Err(source) => return Err(RenderError::Css { source }),
            }
        }
    } else {
        let parallelism = thread::available_parallelism().map_or(1, usize::from);
        let class_maps = |roots: &[StylesheetRoot]| match compiler.class_maps(roots, parallelism) {
            Ok(maps) => Ok(maps),
            Err(source) => Err(RenderError::Css { source }),
        };
        // A root that its graph names by another path compiles last, and its class maps never
        // replace those that another document uses.
        let (renamed, roots): (Vec<_>, Vec<_>) = roots.into_iter().partition(|root| {
            names
                .names(&root.path)
                .iter()
                .any(|name| *name != root.path)
        });
        let maps = class_maps(&roots)?;
        if !renamed.is_empty() {
            styles.maps = class_maps(&renamed)?;
        }
        styles.maps.extend(maps);
    }
    if names.graphs.is_empty() {
        fill_uncovered(compiler, &mut styles, graph, params, None, postcss)?;
    } else {
        for graph in names.graphs {
            fill_uncovered(
                compiler,
                styles.for_folder(Some(&graph.folder)),
                ModuleGraph::new(&graph.modules, &graph.value_imports),
                params,
                Some(&graph.folder),
                postcss,
            )?;
        }
    }
    Ok(styles)
}

/// Compile each CSS Module that no root reaches for its class map, with the PostCSS
/// module that `postcss` gives such a file. A module that is only a value has no map.
fn fill_uncovered(
    compiler: &dyn ClassMapCompiler,
    styles: &mut BundleStyles,
    graph: ModuleGraph<'_>,
    params: &Bundle,
    folder: Option<&str>,
    postcss: &PostcssOwners<'_>,
) -> Result<()> {
    for path in graph
        .modules
        .keys()
        .filter(|path| stylesheets::css_module(path, params.vite))
    {
        if !styles.maps.contains_key(path)
            && !stylesheets::ignored_for(path, &params.module_resolution.loaders, params.vite)
            && !graph.value_only(path)
        {
            let root = StylesheetRoot {
                path: path.clone(),
                stylesheets: vec![path.clone()],
                excluded: Default::default(),
                vite_folder: folder.map(|folder| ViteStylesheetFolder::Standard(folder.into())),
                local_css: true,
                postcss: postcss.uncovered(path),
            };
            let scope = match (params.vite, folder) {
                (_, Some(_)) => InputScope::FolderSetup,
                (true, None) => InputScope::Shared,
                (false, None) => InputScope::Ignore,
            };
            match compiler.bundle(&root) {
                Ok(bundle) => styles.add(bundle, scope),
                Err(source) => return Err(RenderError::Css { source }),
            }
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/class_maps/uncovered_tests.rs"]
mod uncovered_tests;
