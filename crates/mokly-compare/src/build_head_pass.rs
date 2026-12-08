//! Inputs and progress reporting for a head-only static view pass.

use mokly_graph::types::{RenderGeneration, RenderSummary};

use crate::comparison_types::ViewSink;
use crate::error::Result;

/// Inputs for validating and writing one head generation.
pub struct HeadPassInput<'a> {
    /// Current generation to validate and render.
    pub head: &'a dyn RenderGeneration,
    /// Sink that receives each validated head view in route order.
    pub sink: &'a dyn ViewSink,
    /// Optional observer for successful head reads.
    pub progress: Option<&'a dyn PassProgress>,
}

/// Reports one successful head read.
pub trait PassProgress: Send + Sync {
    /// Record that one head view finished reading.
    fn rendered(&self);
}

/// Stub for the head-only pass.
pub(crate) fn stub() -> Result<RenderSummary> {
    Ok(RenderSummary::default())
}
