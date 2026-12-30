//! One lookup of the name that a module graph gives a module of the catalogue.

use std::collections::BTreeMap;

use crate::render_sources::{JavaScriptFolderGraph, JavaScriptGeneration};

/// The modules of one graph and the names of those that its virtual entry imports.
#[derive(Clone, Copy)]
pub struct RootModules<'a> {
    /// The modules of the graph by name, with their ordered imports.
    pub modules: &'a BTreeMap<String, Vec<String>>,
    /// The name of each entry module, stories file, and renderer, by its
    /// repository-relative path.
    pub names: &'a BTreeMap<String, String>,
}

impl JavaScriptGeneration {
    /// The root modules of the one graph of a generation without folder graphs.
    pub fn root_names(&self) -> RootModules<'_> {
        RootModules {
            modules: &self.modules,
            names: &self.root_modules,
        }
    }
}

impl JavaScriptFolderGraph {
    /// The root modules of this graph.
    pub fn root_names(&self) -> RootModules<'_> {
        RootModules {
            modules: &self.modules,
            names: &self.root_modules,
        }
    }
}

impl<'a> RootModules<'a> {
    /// The name of the module at a repository-relative path. A compiler names a file
    /// behind a symbolic link by its real path. A module that only another module
    /// imports has no entry name, so its path must be its name.
    pub fn name(&self, path: &str) -> Option<&'a str> {
        let named = self
            .names
            .get(path)
            .and_then(|name| self.modules.get_key_value(name));
        named
            .or_else(|| self.modules.get_key_value(path))
            .map(|(name, _)| name.as_str())
    }

    /// The path and the name of the entry module of a definition, story, or saved slot
    /// handle. A path can contain `#`, so the longest path of a module before a `#` wins.
    pub fn handle<'h>(&self, handle: &'h str) -> Option<(&'h str, &'a str)> {
        handle
            .match_indices('#')
            .rev()
            .map(|(index, _)| &handle[..index])
            .find_map(|path| Some((path, self.name(path)?)))
    }
}

#[cfg(test)]
#[path = "_tests_/root_modules_tests.rs"]
mod root_modules_tests;
