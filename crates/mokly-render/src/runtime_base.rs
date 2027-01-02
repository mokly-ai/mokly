//! Every base runtime shares renders one way, from the head, and keeps the `end_service` mark of
//! its head.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use mokly_graph::base_files::BaseFiles;
use mokly_graph::cache_handle::{ProcessInputs, RenderCacheHandle};
use mokly_sidecar::preload_key::PreloadKey;
use mokly_source_interface::tree::SourceTree;

use crate::runtime::Runtime;
use crate::side::BaseSide;

static BASES: AtomicU64 = AtomicU64::new(1);

/// The modules of `NODE_OPTIONS` that the processes of a side loaded.
pub(crate) struct LoadedPreloads(pub(crate) PreloadKey);

impl ProcessInputs for LoadedPreloads {
    fn hold(&self) -> bool {
        self.0.holds()
    }
}

impl Runtime {
    /// This side's access to the render cache. A base reads head renders under equal keys and
    /// keeps its own renders apart, so a head read never takes a render that a base made. The
    /// files at `root` prove that a head render loaded the same repository files. A key of Vite
    /// can miss a file that only the render loads, so each of its bases keeps its own renders.
    pub(crate) fn cache_handle(&self, root: &Path, vite: bool) -> RenderCacheHandle {
        let cache = RenderCacheHandle::new(self.cache.clone());
        match &self.head_styles {
            Some(_) => cache.for_base(Arc::new(BaseFiles::new(
                self.tree.clone(),
                root.to_path_buf(),
                vite.then_some(self.base_number),
            ))),
            None => cache,
        }
    }

    /// The runtime of one base preparation over `tree`. It shares the dependency reader, physical
    /// inputs, sidecar pool, render cache, workers, and style memo of this runtime. It starts its
    /// own stores and reads the original head's stylesheet store only through a weak reference.
    /// It records whether this runtime is a Serve head, and it keeps the `end_service` mark.
    pub fn for_base(
        &self,
        tree: Arc<dyn SourceTree>,
        version: String,
        base: Option<Arc<BaseSide>>,
    ) -> Self {
        let mut runtime = Self::assemble(
            tree,
            self.dependency_tree.clone(),
            self.physical_inputs.clone(),
            self.pool.clone(),
            self.cache.clone(),
            self.workers.clone(),
            version,
            base,
            self.style_references.clone(),
        );
        runtime.base_number = BASES.fetch_add(1, Ordering::Relaxed);
        runtime.end_service = self.end_service;
        runtime.document_store = self.document_store.clone();
        runtime.from_serve_head = self.serve_head();
        runtime.watch_stylesheets = false;
        runtime.head_styles = Some(match &self.head_styles {
            Some(head) => head.clone(),
            None => Arc::downgrade(&self.styles),
        });
        runtime
    }
}

#[cfg(test)]
#[path = "_tests_/one_way_sharing_tests.rs"]
mod one_way_sharing_tests;
