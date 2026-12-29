//! Hold equal documents until every before document has supplied its embed targets.

use std::borrow::Cow;

use crate::comparison_embeds::EmbeddedDocuments;
use crate::comparison_files::generated_snapshot_path;
use crate::comparison_scratch::{Scratch, StoredBytes};
use crate::error::Result;
use crate::stage_writer::PendingComparison;

/// Pending bytes stay outside the generation inventory until a reader needs them.
pub(crate) struct DeferredDocuments {
    scratch: Scratch,
    documents: Vec<(String, StoredBytes)>,
}

impl DeferredDocuments {
    pub(crate) fn new(scratch: Scratch) -> Self {
        Self {
            scratch,
            documents: Vec::new(),
        }
    }

    pub(crate) fn save(&mut self, route: &str, bytes: &[u8]) -> Result<()> {
        let contents = self.scratch.save(Cow::Borrowed(bytes))?;
        self.documents.push((route.into(), contents));
        Ok(())
    }

    /// Write the documents selected by the scan. The scratch ends with the last of them.
    pub(crate) fn write_embedded(
        self,
        embedded: &EmbeddedDocuments,
        writer: &mut PendingComparison,
    ) -> Result<()> {
        for (route, contents) in self.documents {
            if !embedded.contains(&route) {
                continue;
            }
            writer.checkpoint()?;
            let path = generated_snapshot_path(&route);
            writer.write(&path, &contents.read()?)?;
        }
        Ok(())
    }
}
