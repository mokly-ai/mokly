//! Hold equal documents until every before document has supplied its embed targets.

use std::path::PathBuf;
use std::sync::Arc;

use mokly_graph::types::RenderGeneration;

use crate::comparison_embeds::EmbeddedDocuments;
use crate::comparison_files::{generated_snapshot_path, graph};
use crate::error::Result;
use crate::filesystem::Files;
use crate::stage_writer::PendingComparison;

/// Larger catalogues put excess bytes in the private stage until the scan ends.
const MEMORY_LIMIT: usize = 16 * 1024 * 1024;

enum Contents {
    Buffered(Vec<u8>),
    Spilled(usize),
    /// The writer never read the document, so it renders it only when a reader needs it.
    Unread,
}

/// Pending bytes stay outside the generation inventory until a reader needs them.
pub(crate) struct DeferredDocuments<'a> {
    files: Arc<dyn Files>,
    scratch: PathBuf,
    buffered_bytes: usize,
    spilled: bool,
    documents: Vec<(&'a str, Contents)>,
}

impl<'a> DeferredDocuments<'a> {
    pub(crate) fn new(files: Arc<dyn Files>, scratch: PathBuf) -> Self {
        Self {
            files,
            scratch,
            buffered_bytes: 0,
            spilled: false,
            documents: Vec::new(),
        }
    }

    pub(crate) fn save(&mut self, route: &'a str, bytes: &[u8]) -> Result<()> {
        let contents = if bytes.len() <= MEMORY_LIMIT - self.buffered_bytes {
            self.buffered_bytes += bytes.len();
            Contents::Buffered(bytes.to_vec())
        } else {
            if !self.spilled {
                self.files.mkdir(&self.scratch)?;
                self.spilled = true;
            }
            self.files
                .write(&self.scratch.join(self.documents.len().to_string()), bytes)?;
            Contents::Spilled(bytes.len())
        };
        self.documents.push((route, contents));
        Ok(())
    }

    /// Hold a route whose document the writer did not read.
    pub(crate) fn defer(&mut self, route: &'a str) {
        self.documents.push((route, Contents::Unread));
    }

    /// Write only embedded documents, rendering each unread one from `generation`,
    /// then clear scratch before the stage can be installed.
    pub(crate) fn write_embedded(
        self,
        generation: &dyn RenderGeneration,
        embedded: &EmbeddedDocuments<'_>,
        writer: &mut PendingComparison<'_>,
    ) -> Result<()> {
        for (index, (route, contents)) in self.documents.into_iter().enumerate() {
            if !embedded.contains(route) {
                continue;
            }
            writer.checkpoint()?;
            let path = generated_snapshot_path(route);
            match contents {
                Contents::Buffered(bytes) => writer.write(&path, &bytes)?,
                Contents::Spilled(size) => {
                    let bytes = self
                        .files
                        .read(&self.scratch.join(index.to_string()), size)?;
                    writer.write(&path, &bytes)?;
                }
                Contents::Unread => {
                    let artifact = graph(generation.render(route))?;
                    writer.write(&path, &artifact.bytes)?;
                }
            }
        }
        if self.spilled {
            self.files.remove_stage(&self.scratch)?;
        }
        Ok(())
    }
}
