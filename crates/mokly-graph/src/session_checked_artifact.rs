//! A session composition that passed the final logical link checks.

use std::sync::Arc;

use crate::cache::Artifact;
use crate::error::Result;
use crate::session::Session;
use crate::validation;

/// Proof that the composition's links passed the checks of its own session.
pub(crate) struct CheckedArtifact(Arc<Artifact>);

impl CheckedArtifact {
    /// Check every logical fragment in the composition before returning it.
    pub(crate) fn check(session: &Session, artifact: Arc<Artifact>) -> Result<Self> {
        if let Some(document) = &artifact.document {
            validation::links(session, &document.links)?;
        }
        Ok(Self(artifact))
    }

    /// Borrow the checked composition for cache and closure work.
    pub(crate) fn artifact(&self) -> &Arc<Artifact> {
        &self.0
    }

    /// Return the checked composition at a render boundary.
    pub(crate) fn into_artifact(self) -> Arc<Artifact> {
        self.0
    }
}
