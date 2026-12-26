//! The Vite compiler of stylesheet roots adds the native transforms to the shared compile.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_css::error::Result;
use mokly_css::types::StylesheetRoot;
use mokly_css::watch_inputs::WatchInputs;

use crate::stylesheet_compiler::{CapturingCompiler, Compilation, RootCompiler, TransformedInputs};
use crate::vite_stylesheets::ViteStylesheets;

pub(crate) struct ViteRootCompiler {
    pub(crate) base: CapturingCompiler,
    pub(crate) transform: Arc<ViteStylesheets>,
}

impl RootCompiler for ViteRootCompiler {
    fn compile(&self, root: &StylesheetRoot) -> Result<Compilation> {
        let transform = self.transform.for_root(root.vite_folder.as_ref());
        let transformed = || TransformedInputs {
            files: self.transform.inputs(root),
            replaced: self.transform.replaced(),
        };
        let mut compilation = self
            .base
            .compile_with(root, Some(&transform), &transformed)?;
        self.transform.record_inputs(root, &mut compilation);
        Ok(compilation)
    }

    fn watch_files(&self, files: &BTreeSet<String>) -> Result<WatchInputs> {
        self.base.watched(files, None, &self.transform.replaced())
    }

    fn watch_directories(
        &self,
        directories: BTreeMap<String, BTreeSet<String>>,
    ) -> Result<WatchInputs> {
        self.base.watch_directories(directories)
    }
}
