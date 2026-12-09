//! Build and Serve base runtimes derive their cache access and their `end_service` mark from the
//! command profile.

use std::sync::Arc;

use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_source_interface::tree::SourceTree;

use crate::runtime::Runtime;
use crate::side::BaseSide;

#[derive(Clone, Copy)]
pub(crate) enum RenderCacheMode {
    Shared,
    BuildHead,
    BuildBase,
}

impl RenderCacheMode {
    fn for_base(self) -> Self {
        match self {
            Self::Shared => Self::Shared,
            Self::BuildHead | Self::BuildBase => Self::BuildBase,
        }
    }
}

impl Runtime {
    /// Select one-way render sharing for a build or publication with Changes.
    pub fn enable_build_cache_sharing(&mut self) {
        self.render_cache_mode = RenderCacheMode::BuildHead;
    }

    pub(crate) fn cache_handle(&self) -> RenderCacheHandle {
        let cache = RenderCacheHandle::new(self.cache.clone());
        match self.render_cache_mode {
            RenderCacheMode::Shared | RenderCacheMode::BuildHead => cache,
            RenderCacheMode::BuildBase => cache.for_build_base(),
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
        runtime.render_cache_mode = self.render_cache_mode.for_base();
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
