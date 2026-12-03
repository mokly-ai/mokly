//! Fallible restoration boundary for immutable captured documents.

use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_graph::document_error::Result;
use mokly_graph::packed_closure::PackedClosure;
use mokly_graph::packed_view::PackedView;
use mokly_model::usage::CatalogueUsage;

/// Restore the retained document, or let the capture return to its source.
#[cfg_attr(test, unimock::unimock(api = DocumentRestorerMock))]
pub(crate) trait DocumentRestorer: Send + Sync {
    /// Trusted in-process codecs may prove restoration without running a fallback.
    fn proves_restore(&self) -> bool {
        false
    }
    /// Decode one trusted in-process view.
    fn restore(&self, view: &PackedView) -> Result<Artifact>;
    /// Read the document facts.
    fn usage(&self, view: &PackedView) -> Result<Option<CatalogueUsage>>;
    /// Read the resource closure.
    fn closure(&self, closure: &PackedClosure) -> Result<Closure>;
}

/// The shared lossless codec used by real captures.
pub(crate) struct LosslessRestorer;

impl DocumentRestorer for LosslessRestorer {
    fn proves_restore(&self) -> bool {
        true
    }
    fn restore(&self, view: &PackedView) -> Result<Artifact> {
        view.restore()
    }
    fn usage(&self, view: &PackedView) -> Result<Option<CatalogueUsage>> {
        view.usage()
    }
    fn closure(&self, closure: &PackedClosure) -> Result<Closure> {
        closure.unpack()
    }
}
