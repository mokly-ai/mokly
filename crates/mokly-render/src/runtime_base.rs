//! Every base runtime shares renders one way, from the head, and keeps the `end_service` mark of
//! its head.

use std::sync::Arc;

use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_source_interface::tree::SourceTree;

use crate::runtime::Runtime;
use crate::side::BaseSide;

impl Runtime {
    /// This side's access to the render cache. A base reads head renders under equal keys and
    /// keeps its own renders apart, so a head read never takes a render that a base made.
    pub(crate) fn cache_handle(&self) -> RenderCacheHandle {
        let cache = RenderCacheHandle::new(self.cache.clone());
        match &self.head_styles {
            Some(_) => cache.for_base(),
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
