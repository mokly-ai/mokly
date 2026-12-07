//! Restore the immutable head inputs of an early view read.

use std::sync::Arc;

use crate::cache::Artifact;
use crate::collection_input::{EncodedComparisonDocument, graph_codec};
use crate::error::{Result, invalid};
use crate::key::NodeKey;
use crate::packed_view::PackedView;
use crate::session::Session;
use crate::types::ComparisonDocument;

pub(crate) fn restore(
    session: &Session,
    route: &str,
    packed: &EncodedComparisonDocument,
    base_key: Option<&NodeKey>,
) -> Result<ComparisonDocument> {
    let closure = graph_codec(packed.closure.unpack())?;
    let artifact = artifact(session, route, &packed.document, base_key)?;
    Ok(ComparisonDocument { artifact, closure })
}

pub(crate) fn artifact(
    session: &Session,
    route: &str,
    packed: &PackedView,
    base_key: Option<&NodeKey>,
) -> Result<Arc<Artifact>> {
    let plan = session
        .state
        .plans
        .get(route)
        .ok_or_else(|| invalid(route, "document route is absent from this generation"))?;
    if let Some(cached) = session.state.cache.get(&plan.key) {
        return Ok(cached);
    }
    let artifact = Arc::new(graph_codec(packed.restore())?);
    if base_key == Some(&plan.key) {
        session
            .state
            .cache
            .insert(plan.key.clone(), artifact.clone());
    }
    Ok(artifact)
}
