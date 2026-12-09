//! Install ready metadata after expensive projection and before its public pointer.

use std::collections::BTreeMap;
use std::sync::Arc;

use crate::changes::Accepted;
use crate::comparison_metadata::Metadata;
use crate::comparison_store::Comparisons;
use crate::error::Result;

/// The ready value of a Changes publication: a classification and the metadata prepared for
/// it. Its short installation precedes the atomic ready-state swap.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ChangeInstallationMock))]
pub trait ChangeInstallation: Send + Sync {
    /// The classification that the next index will advertise.
    fn accepted(&self) -> &Arc<Accepted>;
    /// Content ids of the exact historical files prepared for installation.
    fn detail_ids(&self) -> &BTreeMap<String, String>;
    /// Install immutable metadata or leave the public state unpublished on failure.
    fn install(&self) -> Result<()>;
}

/// Bytes prepared by the background classifier, with their retained source owner.
pub(crate) struct MetadataInstallation<'a> {
    /// The process's immutable generation store.
    pub(crate) store: &'a dyn Comparisons,
    /// The classification that the next index will advertise.
    pub(crate) accepted: &'a Arc<Accepted>,
    /// Canonical metadata without snapshot documents.
    pub(crate) metadata: &'a Metadata,
}

impl ChangeInstallation for MetadataInstallation<'_> {
    fn accepted(&self) -> &Arc<Accepted> {
        self.accepted
    }

    fn detail_ids(&self) -> &BTreeMap<String, String> {
        &self.metadata.detail_ids
    }

    fn install(&self) -> Result<()> {
        self.store
            .install(self.accepted.clone(), self.metadata.files.clone())
    }
}
