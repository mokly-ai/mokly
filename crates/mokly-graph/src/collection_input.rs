//! Workers release decoded documents before their ordered capture hand-off.

use std::fmt;
use std::mem;

use crate::allocation::block_bytes;
use crate::closure::Closure;
use crate::comparison_proof::ContentIdentity;
use crate::document_codec::EncodedView;
use crate::document_error;
use crate::error::{GraphError, InternalError, Result};
use crate::packed_closure::PackedClosure;
use crate::packed_view::PackedView;
use crate::types::ComparisonDocument;

/// Encoding boundary supplied by a collector, including any checking wrapper.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ComparisonEncoderMock))]
pub trait ComparisonEncoder: Send + Sync {
    /// Encode and identify the checked input without retaining its decoded artifact.
    fn encode(
        &self,
        route: &str,
        input: &ComparisonDocument,
    ) -> Result<(EncodedView, ContentIdentity)>;
}

/// The normal lossless encoder, used by collectors without extra checks.
pub struct DocumentEncoder;

impl ComparisonEncoder for DocumentEncoder {
    fn encode(
        &self,
        _route: &str,
        input: &ComparisonDocument,
    ) -> Result<(EncodedView, ContentIdentity)> {
        graph_codec(EncodedView::encode_identified(&input.artifact))
    }
}

/// One packed view waiting for its route's capture turn.
pub struct EncodedComparisonDocument {
    /// Exact compressed document payload and packed composition facts.
    pub document: PackedView,
    /// Exact codec input identity for retained equal-document admission.
    pub identity: ContentIdentity,
    /// Packed authored resources and comparison evidence.
    pub closure: PackedClosure,
}

impl EncodedComparisonDocument {
    /// Encode and pack one transient decoded input on its current worker.
    pub fn encode(
        route: &str,
        input: ComparisonDocument,
        encoder: &dyn ComparisonEncoder,
    ) -> Result<Self> {
        let (document, identity, closure) = release(route, input, encoder)?;
        Ok(Self {
            document: graph_codec(PackedView::pack(document))?,
            identity,
            closure: graph_codec(PackedClosure::pack(closure))?,
        })
    }

    /// Charge the queued input beside already retained views in the same bound.
    pub fn retained_bytes(&self, route: &str) -> usize {
        charge(route, &self.document, &self.closure)
    }
}

/// Room for one view's slot in a collection of kept views, beyond the inline
/// sizes that the charge already counts.
pub const VIEW_SLOT_BYTES: usize = 256;

/// Charge one waiting or kept view: its allocator blocks, its inline sizes, and
/// [`VIEW_SLOT_BYTES`] for its slot among the kept views.
pub fn charge(route: &str, document: &PackedView, closure: &PackedClosure) -> usize {
    VIEW_SLOT_BYTES
        + block_bytes(route.len())
        + mem::size_of::<ContentIdentity>()
        + document.retained_bytes()
        + closure.retained_bytes()
}

/// Encode one input and release its decoded artifact before packing allocates.
fn release(
    route: &str,
    input: ComparisonDocument,
    encoder: &dyn ComparisonEncoder,
) -> Result<(EncodedView, ContentIdentity, Closure)> {
    let (document, identity) = encoder.encode(route, &input)?;
    Ok((document, identity, input.closure))
}

pub(crate) fn graph_codec<T>(result: document_error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(GraphError::Internal(InternalError::Provider {
            source: Box::new(source),
        })),
    }
}

impl fmt::Debug for EncodedComparisonDocument {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("EncodedComparisonDocument")
            .field("encoded_bytes", &self.document.bytes())
            .field("closure_retained_bytes", &self.closure.retained_bytes())
            .finish()
    }
}
