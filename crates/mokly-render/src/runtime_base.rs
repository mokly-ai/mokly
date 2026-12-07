//! Base runtimes share the head's services and reach the render cache through the base handle.

use std::sync::Arc;

use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_source_interface::tree::SourceTree;

use crate::runtime::Runtime;
use crate::side::BaseSide;

impl Runtime {
    /// A base runtime reads head renders first and keeps its own renders apart, in every command.
    pub(crate) fn cache_handle(&self) -> RenderCacheHandle {
        let cache = RenderCacheHandle::new(self.cache.clone());
        if self.head_styles.is_some() {
            cache.for_base()
        } else {
            cache
        }
    }

    /// The runtime of one base preparation over `tree`. It shares the dependency reader, physical
    /// inputs, sidecar pool, render cache, workers, and style memo of this runtime. It starts its
    /// own stores and reads the original head's stylesheet store only through a weak reference.
    /// It records whether this runtime is a Serve head.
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
#[path = "_tests_/serve_render_sharing_tests.rs"]
mod serve_render_sharing_tests;
