//! Evaluate evicted resources and release worker trees after collecting metadata.

use std::sync::Arc;

use crate::asset_delivery::AssetRead;
use crate::cache::Artifact;
use crate::closure::{ClosureBuilder, GeneratedResources};
use crate::error::{GraphError, Result};
use crate::session::Session;
use crate::stylesheet_keys;
use crate::types::ComparisonDocument;
use crate::workers::{DocumentWorker, ValidatedView};

impl GeneratedResources for Session {
    fn open_asset(&self, route: &str) -> Result<Option<Box<dyn AssetRead>>> {
        self.open_asset_input(route)
    }
    fn contains_resource(&self, route: &str) -> Result<bool> {
        Ok(self.state.resources.contains_key(route))
    }

    fn resource(&self, route: &str) -> Result<Option<Vec<u8>>> {
        if let Some(mut asset) = self.open_asset(route)? {
            return Ok(Some(asset.read_bytes()?));
        }

        let Some(plan) = self.state.resources.get(route) else {
            return Ok(None);
        };
        if let Some(artifact) = self.state.cache.stylesheet(&plan.document_key) {
            return Ok(Some(artifact.bytes.clone()));
        }
        let (bytes, prepared) = if let Some(bytes) = self.state.stylesheet_text.text(route) {
            (bytes, true)
        } else {
            let bundle = match self.state.stylesheets.bundle(&plan.root) {
                Ok(bundle) => bundle,
                Err(source) => return Err(GraphError::Css { source }),
            };
            let prepared = stylesheet_keys::output(&bundle) == plan.document_key;
            (bundle.css.into_bytes(), prepared)
        };
        // A rebuild whose output differs from the prepared identity keeps today's delivery,
        // but it never fills the entry of that identity, which the other side can share.
        if prepared {
            self.state.cache.insert_stylesheet(
                plan.document_key.clone(),
                Arc::new(Artifact {
                    bytes: bytes.clone(),
                    document: None,
                    fragment: None,
                    content_type: plan.content_type.clone(),
                }),
            );
        }
        Ok(Some(bytes))
    }
    fn is_document(&self, route: &str) -> bool {
        self.state.plans.contains_key(route)
    }
}

impl DocumentWorker for Session {
    fn validate(&self, route: &str) -> Result<ValidatedView> {
        ValidatedView::from_input(route, &self.validation_input(route, false)?)
    }
}

impl Session {
    pub(crate) fn validation_input(
        &self,
        route: &str,
        capture: bool,
    ) -> Result<ComparisonDocument> {
        let (input, _) = self.validation_input_with_fallback(route, capture, None)?;
        Ok(input)
    }

    /// Read and check one document, and tell whether this read composed it.
    pub(crate) fn validation_input_with_fallback(
        &self,
        route: &str,
        capture: bool,
        fallback: Option<&Arc<Artifact>>,
    ) -> Result<(ComparisonDocument, bool)> {
        let read = {
            let span =
                capture.then(|| tracing::info_span!("review.capture-document", status = "error"));
            let _scope = span.as_ref().map(tracing::Span::enter);
            let prefetched = if capture {
                let flights = self
                    .state
                    .prefetch
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .clone();
                flights.and_then(|flights| flights.read(route))
            } else {
                None
            };
            let read = match prefetched {
                Some(result) => result?,
                None => self.raw_with_fallback(route, fallback)?,
            };
            if let Some(span) = &span {
                span.record("status", "ok");
            }
            read
        };
        let document = read
            .artifact
            .document
            .as_ref()
            .expect("rendered document artifacts carry their composed tree");
        let closure = {
            let span =
                capture.then(|| tracing::info_span!("review.capture-closure", status = "error"));
            let _scope = span.as_ref().map(tracing::Span::enter);
            let closure = match self.walker().collect(
                route,
                &document.tree,
                &document.resources,
                self.viewer_fonts(route),
            ) {
                Ok(closure) => closure,
                Err(source) => {
                    return Err(GraphError::Attempt {
                        failures: vec![source],
                        warnings: document.warnings.clone(),
                    });
                }
            };
            if let Some(span) = &span {
                span.record("status", "ok");
            }
            closure
        };
        self.state.cache.retain(&self.state.plans[route].key, &read);
        let composed = read.is_composed();
        Ok((
            ComparisonDocument {
                artifact: read.artifact,
                closure,
            },
            composed,
        ))
    }
}
