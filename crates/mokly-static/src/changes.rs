//! Publication identity and comparison metadata at the static boundary.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::output::upload::{BuildInventory, Comparison, Publication, UploadMetadata};
use mokly_model::output::upload_fields::{BaseRef, ConfigPath};

use crate::error::{Error, InternalError, Result};

/// Publication context finalized after the comparison inventory is complete.
pub struct PublicationInput {
    /// Git identity pinned before rendering.
    pub identity: Publication,
    /// Configuration path relative to the publication repository.
    pub config_path: ConfigPath,
    /// Exact UTC millisecond timestamp.
    pub exported_at: String,
}

impl PublicationInput {
    pub(crate) fn metadata(&self, changes: Option<&ComparisonResult>) -> Result<UploadMetadata> {
        let comparison = match changes {
            Some(ready) => match BaseRef::new(&ready.snapshot.base_ref) {
                Ok(base_ref) => Some(Comparison {
                    base_ref,
                    base_sha: ready.snapshot.base_commit.clone(),
                }),
                Err(source) => return Err(Error::UploadField { source }),
            },
            None => None,
        };
        match self.identity.metadata(&BuildInventory {
            config_path: self.config_path.clone(),
            exported_at: self.exported_at.clone(),
            comparison,
        }) {
            Ok(metadata) => Ok(metadata),
            Err(source) => Err(InternalError::Format { source }.into()),
        }
    }
}
