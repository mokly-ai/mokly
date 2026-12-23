//! Frozen resources keep the first digest of each route and reject a later difference.

use mokly_graph::comparison_proof::{ComparisonRead, ContentIdentity, ProofMode, content_identity};
use mokly_graph::error::{GraphError, InternalError, Result};
use mokly_model::namespace::generated;

use crate::comparison_graph::FrozenResources;
use crate::error::ServerError;

impl FrozenResources {
    pub(crate) fn check(&self, route: &str, observed: Option<String>) -> Result<()> {
        let mut digests = self
            .digests
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(expected) = digests.get(route) {
            if expected != &observed {
                return Err(GraphError::Internal(InternalError::Provider {
                    source: Box::new(ServerError::ChangesReplaced),
                }));
            }
        } else {
            digests.insert(route.into(), observed);
        }
        Ok(())
    }
    pub(crate) fn document_identity(
        &self,
        route: &str,
        mode: ProofMode,
    ) -> Option<ContentIdentity> {
        let digest = self
            .digests
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(&generated(route))?
            .clone();
        let identity = self
            .inner
            .comparison_identity(ComparisonRead::Document, route, mode)?;
        Some(content_identity(
            &serde_json::to_vec(&(identity, digest)).ok()?,
        ))
    }
}
