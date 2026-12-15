//! Document bytes shared by current and temporary render delivery.

use std::sync::Arc;

use axum::body::Bytes;
use mokly_graph::cache::Artifact;
use mokly_static::frame_probe;

use crate::assets::File;
use crate::backend::GraphDocuments;
use crate::error::{InternalError, Result, ServerError};

impl GraphDocuments {
    /// Add the hosted frame probe or share the original artifact bytes.
    pub(crate) fn document_file(&self, route: &str, artifact: Arc<Artifact>) -> Result<File> {
        let content_type = artifact.content_type.clone();
        let bytes = if self.renders.hosted {
            let document =
                artifact
                    .document
                    .as_ref()
                    .ok_or_else(|| InternalError::MissingDocument {
                        route: route.into(),
                    })?;
            match frame_probe::inject(document, route) {
                Ok(bytes) => Bytes::from(bytes),
                Err(source) => {
                    return Err(ServerError::FrameProbe {
                        source: Box::new(source),
                        warnings: document.warnings.clone(),
                    });
                }
            }
        } else {
            Bytes::from_owner(ArtifactBytes(artifact))
        };
        Ok(File {
            bytes,
            content_type,
        })
    }
}

struct ArtifactBytes(Arc<Artifact>);

impl AsRef<[u8]> for ArtifactBytes {
    fn as_ref(&self) -> &[u8] {
        &self.0.bytes
    }
}
