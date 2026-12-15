//! Explicit engine policies preserve the comparison span in scheduling proofs.

use std::sync::Arc;

use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::types::RenderGeneration;

use crate::comparison::Engine;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_types::{ComparisonRequest, ComparisonResult};
use crate::error::Result;
use crate::moves::Detector;

/// Run a chosen policy without a Serve reuse collection.
#[tracing::instrument(name = "review.compare-views", skip_all, fields(admitted_views = 0u64))]
pub(super) fn compare(
    engine: &Engine,
    before: Arc<dyn RenderGeneration>,
    after: Arc<dyn RenderGeneration>,
    policy: UncapturedPreparation,
) -> Result<ComparisonResult> {
    engine.compare_reusing(
        &ComparisonRequest {
            base_ref: "base".into(),
            base_commit: "b".repeat(40),
            catalogue_identity: "a".repeat(64),
        },
        before,
        after,
        None,
        policy,
    )
}

/// Keep the ordered source-read policy used by Serve.
pub(super) fn ordered(
    before: Arc<dyn RenderGeneration>,
    after: Arc<dyn RenderGeneration>,
) -> Result<ComparisonResult> {
    compare(
        &Engine {
            moves: Arc::new(Detector),
            css: Arc::new(MemoryParsedCss::new(4096)),
        },
        before,
        after,
        UncapturedPreparation::Ordered,
    )
}
