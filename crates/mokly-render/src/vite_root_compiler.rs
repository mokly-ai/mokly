//! The Vite compiler of stylesheet roots adds the native transforms to the shared compile.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_css::error::Result;
use mokly_css::types::StylesheetRoot;
use mokly_css::watch_inputs::WatchInputs;

use mokly_sidecar::failed_lookups::FailedLookups;

use crate::stylesheet_compiler::{CapturingCompiler, Compilation, RootCompiler};
use crate::vite_stylesheets::ViteStylesheets;
use crate::watch_mapping::Name;

pub(crate) struct ViteRootCompiler {
    pub(crate) base: CapturingCompiler,
    pub(crate) transform: Arc<ViteStylesheets>,
}

impl ViteRootCompiler {
    /// Compile a root once, and say whether all its transforms used the same Storybook folders.
    fn transform(&self, root: &StylesheetRoot, fresh: bool) -> Result<(Compilation, bool)> {
        let transform = self.transform.for_root(root.vite_folder.as_ref(), fresh);
        let transformed = || transform.inputs();
        let mut compilation = self
            .base
            .compile_with(root, Some(&transform), &transformed)?;
        let same_folders = transform.record_inputs(&mut compilation);
        Ok((compilation, same_folders))
    }
}

impl RootCompiler for ViteRootCompiler {
    /// A Storybook folder can change between two transforms of a root. The root then compiles
    /// once more, so that one stylesheet does not mix two setups.
    fn compile(&self, root: &StylesheetRoot) -> Result<Compilation> {
        let (compilation, same_folders) = self.transform(root, false)?;
        if same_folders {
            return Ok(compilation);
        }
        Ok(self.transform(root, true)?.0)
    }

    fn watch_files(&self, files: &BTreeSet<String>) -> Result<WatchInputs> {
        let files = files.iter().map(Name::from);
        self.base.watched(files, None, &self.transform.replaced())
    }

    fn limit_places(&self, places: &FailedLookups) -> Result<()> {
        self.base.limit_places(places)
    }

    fn watch_folders(&self, folders: &BTreeSet<String>) -> Result<WatchInputs> {
        self.base.watch_folders(folders)
    }

    fn watch_directories(
        &self,
        directories: BTreeMap<String, BTreeSet<String>>,
    ) -> Result<WatchInputs> {
        self.base.watch_directories(directories)
    }
}

#[cfg(test)]
#[path = "_tests_/vite_root_compiler_tests.rs"]
mod vite_root_compiler_tests;
