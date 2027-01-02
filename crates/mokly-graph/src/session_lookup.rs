//! One ordinary cache/store read shared by foreground and background composition.

use std::sync::Arc;

use mokly_html::prepared_root::PreparedRoot;
use mokly_model::runtime_diagnostic::RuntimeCode;

use crate::base_files;
use crate::cache::Artifact;
use crate::cache_handle::{RenderOrigin, RenderRead};
use crate::document_composition;
use crate::document_store::StoreKey;
use crate::error::{GraphError, Result, absent_route};
use crate::session::Session;
use crate::session_render::record_axes;
use crate::types::RenderGeneration;
use crate::validation;

pub(crate) enum DocumentRead {
    Hit(RenderRead),
    Miss(DocumentMiss),
}

/// The store entry of a fresh render, and the head render that a base can fall back to.
pub(crate) struct DocumentMiss {
    stored: Option<StoreKey>,
    unproved: Option<Arc<Artifact>>,
}

impl DocumentMiss {
    /// Retained key capacity. A head has no render to fall back to.
    pub(crate) fn capacity(&self) -> usize {
        self.stored.as_ref().map_or(0, |key| key.0.capacity())
    }
}

impl Session {
    pub(crate) fn raw_lookup(
        &self,
        route: &str,
        held_head: Option<&Arc<Artifact>>,
    ) -> Result<DocumentRead> {
        let plan = self
            .state
            .plans
            .get(route)
            .ok_or_else(|| absent_route(route))?;
        record_axes(plan);
        let unproved = match self.state.cache.read(&plan.key, held_head) {
            Ok(read) => {
                if !matches!(read.origin, RenderOrigin::HeadSlot) {
                    tracing::Span::current().record("cache_hit", true);
                }
                return Ok(DocumentRead::Hit(read));
            }
            Err(unproved) => unproved,
        };
        let keys = self.stored_keys(route);
        if let (Some(keys), Some(persistence)) = (&keys, &self.state.inputs.persistence)
            && let Some(artifact) = keys.load(persistence.store.as_ref())
        {
            if rendered(&artifact) {
                self.state
                    .composer
                    .record_served(&document_composition::request(
                        self,
                        plan,
                        &self.state.catalogue.model.entries[plan.entry],
                    ));
            }
            return Ok(DocumentRead::Hit(RenderRead::local(artifact)));
        }
        Ok(DocumentRead::Miss(DocumentMiss {
            stored: keys.map(|keys| keys.own),
            unproved,
        }))
    }

    pub(crate) fn compose_miss(
        &self,
        route: &str,
        miss: DocumentMiss,
        prepared: Option<PreparedRoot>,
    ) -> Result<RenderRead> {
        let plan = self
            .state
            .plans
            .get(route)
            .ok_or_else(|| absent_route(route))?;
        let entry = &self.state.catalogue.model.entries[plan.entry];
        let DocumentMiss { stored, unproved } = miss;
        let composed = document_composition::document(self, plan, entry, prepared, None);
        if let Some(head) = unproved
            && stands_in(&head, &composed)
        {
            self.check_cancelled()?;
            return Ok(RenderRead {
                artifact: head,
                origin: RenderOrigin::HeadCache,
            });
        }
        match composed {
            Ok(artifact) => {
                if let Some(key) = stored {
                    self.state
                        .fresh
                        .lock()
                        .unwrap_or_else(|error| error.into_inner())
                        .insert(plan.key.0.clone(), key);
                }
                Ok(RenderRead::local(artifact))
            }
            Err(source) => Err(GraphError::Document {
                entry: entry.metadata.path.clone(),
                source: Box::new(source),
            }),
        }
    }

    /// One document whose links hold, kept in the render cache.
    pub(crate) fn linked_document(&self, route: &str) -> Result<Arc<Artifact>> {
        let read = self.raw(route)?;
        if let Some(document) = &read.artifact.document {
            validation::links(self, &document.links)?;
        }
        self.state.cache.retain(&self.state.plans[route].key, &read);
        Ok(read.artifact)
    }
}

/// Whether the head render replaces a failed one of a base. The base can have other code than a
/// build that the head loaded, and then the failure is a result of its own.
fn stands_in(head: &Artifact, composed: &Result<Arc<Artifact>>) -> bool {
    match composed {
        Ok(own) => !rendered(own) && !base_files::replaces(own, head),
        Err(GraphError::Html { source }) => source
            .runtime_diagnostic()
            .is_none_or(|diagnostic| diagnostic.code != RuntimeCode::Bundle),
        Err(_) => true,
    }
}

/// Whether a document shows its entry, and not the failure of a story.
fn rendered(artifact: &Artifact) -> bool {
    artifact
        .document
        .as_ref()
        .is_none_or(|document| document.story_render_failure().is_none())
}
