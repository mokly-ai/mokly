//! Document bytes shared by current and temporary render delivery.

use std::sync::Arc;

use axum::body::Bytes;
use mokly_graph::cache::Artifact;
use mokly_static::{frame_probe, live_document::LiveMap};

use crate::assets::File;
use crate::backend::GraphDocuments;
use crate::error::{InternalError, Result, ServerError};
use crate::host_origin::HostHeaders;
use crate::live_port::LivePort;
use crate::live_views::LiveViews;

impl GraphDocuments {
    /// Enable the hosted frame probe in current and temporary documents.
    pub fn with_host_origin(mut self, host_origin: Option<HostHeaders>) -> Self {
        self.probe_on_main = host_origin.is_some();
        self.renders.hosted |= self.probe_on_main;
        self
    }

    /// Enable live output without changing the main-port sandbox.
    pub fn with_live(mut self, port: Option<Arc<LivePort>>, views: Option<Arc<LiveViews>>) -> Self {
        self.renders.hosted |= port.is_some();
        self.live_port = port;
        self.live_views = views;
        self
    }

    pub(crate) fn served_document(&self, route: &str, probe: bool) -> Result<Option<File>> {
        self.render(route, true, |artifact| {
            let live = if probe
                && artifact
                    .document
                    .as_ref()
                    .is_some_and(|document| document.story_render_failure().is_none())
            {
                self.live_views.as_ref().and_then(|views| views.map(route))
            } else {
                None
            };
            self.document_file(route, artifact, probe, live)
        })
    }

    /// Add the hosted frame probe or share the original artifact bytes.
    pub(crate) fn document_file(
        &self,
        route: &str,
        artifact: Arc<Artifact>,
        probe: bool,
        live: Option<LiveMap>,
    ) -> Result<File> {
        let content_type = artifact.content_type.clone();
        let bytes = if probe {
            let document =
                artifact
                    .document
                    .as_ref()
                    .ok_or_else(|| InternalError::MissingDocument {
                        route: route.into(),
                    })?;
            match frame_probe::inject_with_live(document, route, live) {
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
