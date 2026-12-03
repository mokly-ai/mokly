//! Route base class-map roots through the runtime's ordered stylesheet workers.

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

/// Prepare all class maps for one bundle attempt and then fill uncovered module roots.
pub(crate) fn class_maps(
    compiler: &dyn ClassMapCompiler,
    modules: &BTreeMap<String, Vec<String>>,
    params: &methods::Bundle,
    workers: Option<&dyn RenderWorkers>,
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
    let mut maps = roots(compiler, &stylesheet_roots, workers)?;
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

/// Use ordered workers for a base, or keep the head compiler's preparation policy.
pub(crate) fn roots(
    compiler: &dyn ClassMapCompiler,
    roots: &[StylesheetRoot],
    workers: Option<&dyn RenderWorkers>,
) -> Result<ClassMaps> {
    if let Some(workers) = workers {
        let bundles = match workers.stylesheets(roots, &ClassMapWorker { compiler }) {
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
        return Ok(maps);
    }
    let parallelism = thread::available_parallelism().map_or(1, usize::from);
    match compiler.class_maps(roots, parallelism) {
        Ok(maps) => Ok(maps),
        Err(source) => Err(RenderError::Css { source }),
    }
}

/// Retain only the class maps while the ordered worker pass collects its results.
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
