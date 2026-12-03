//! Prepare class-map roots with the policy chosen for the bundle attempt.

use std::collections::BTreeMap;
use std::thread;

use mokly_css::types::{Bundle, StylesheetRoot};
use mokly_graph::error::{self, GraphError};
use mokly_graph::workers::{RenderWorkers, StylesheetWorker};
use mokly_sidecar::methods;

use crate::error::{RenderError, Result};
use crate::render_environment::ClassMaps;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheets;

/// The root preparation policy for one bundle attempt.
#[derive(Clone, Copy)]
pub(crate) enum ClassMapPath<'a> {
    /// A head attempt uses the compiler's own class-map preparation.
    Head,
    /// A base attempt with PostCSS processes roots in order on the caller.
    BaseSerial,
    /// A plain-CSS base attempt uses the runtime's stylesheet workers.
    BaseWorkers(&'a dyn RenderWorkers),
}

/// Prepare all class maps for one bundle attempt and then fill uncovered module roots.
pub(crate) fn class_maps(
    compiler: &dyn ClassMapCompiler,
    modules: &BTreeMap<String, Vec<String>>,
    params: &methods::Bundle,
    path: ClassMapPath<'_>,
) -> Result<ClassMaps> {
    let entries: Vec<_> = params
        .entry_files
        .iter()
        .chain(&params.stories_files)
        .cloned()
        .collect();
    let stylesheet_roots = stylesheets::roots(
        modules,
        params.renderer.as_deref(),
        &entries,
        &params.module_resolution.loaders,
    );
    let mut maps = roots(compiler, &stylesheet_roots, path)?;
    for path in modules.keys().filter(|path| path.ends_with(".module.css")) {
        if !maps.contains_key(path)
            && !stylesheets::ignored(path, &params.module_resolution.loaders)
        {
            let root = StylesheetRoot {
                path: path.clone(),
                stylesheets: vec![path.clone()],
                excluded: Default::default(),
                local_css: true,
            };
            match compiler.bundle(&root) {
                Ok(bundle) => maps.extend(bundle.css_modules),
                Err(source) => return Err(RenderError::Css { source }),
            }
        }
    }
    Ok(maps)
}

/// Prepare roots with the chosen policy and merge their class maps in root order.
pub(crate) fn roots(
    compiler: &dyn ClassMapCompiler,
    roots: &[StylesheetRoot],
    path: ClassMapPath<'_>,
) -> Result<ClassMaps> {
    let worker = ClassMapWorker { compiler };
    let prepared = match path {
        ClassMapPath::Head => {
            let parallelism = thread::available_parallelism().map_or(1, usize::from);
            return match compiler.class_maps(roots, parallelism) {
                Ok(maps) => Ok(maps),
                Err(source) => Err(RenderError::Css { source }),
            };
        }
        ClassMapPath::BaseSerial => roots.iter().map(|root| worker.stylesheet(root)).collect(),
        ClassMapPath::BaseWorkers(workers) => workers.stylesheets(roots, &worker),
    };
    let bundles = match prepared {
        Ok(bundles) => bundles,
        Err(GraphError::Css { source }) => return Err(RenderError::Css { source }),
        Err(source) => {
            return Err(RenderError::Graph {
                source: Box::new(source),
            });
        }
    };
    let mut maps = ClassMaps::new();
    for bundle in bundles {
        maps.extend(bundle.css_modules);
    }
    Ok(maps)
}

/// Retain only the class maps while the base root pass collects its results.
struct ClassMapWorker<'a> {
    compiler: &'a dyn ClassMapCompiler,
}

impl StylesheetWorker for ClassMapWorker<'_> {
    fn stylesheet(&self, root: &StylesheetRoot) -> error::Result<Bundle> {
        let bundle = match self.compiler.bundle(root) {
            Ok(bundle) => bundle,
            Err(source) => return Err(GraphError::Css { source }),
        };
        Ok(Bundle {
            css_modules: bundle.css_modules,
            resolution_files: Default::default(),
            resolution_roots: Default::default(),
            read_evidence: Default::default(),
            route: String::new(),
            css: String::new(),
            assets: Default::default(),
            inputs: Default::default(),
            imported_by: Default::default(),
            repository_aliases: Default::default(),
            dependency_digests: Default::default(),
            plugin_inputs: Default::default(),
            directories: Vec::new(),
        })
    }
}

#[cfg(test)]
#[path = "_tests_/class_maps/uncovered_tests.rs"]
mod uncovered_tests;
