//! One ordinary cache/store read shared by foreground and background composition.

use std::sync::Arc;

use mokly_html::prepared_root::PreparedRoot;

use crate::cache::Artifact;
use crate::cache_handle::{RenderOrigin, RenderRead};
use crate::document_composition;
use crate::document_store::{ReadOutcome, StoreKey};
use crate::error::{GraphError, Result, absent_route};
use crate::session::Session;
use crate::session_render::record_axes;
use crate::validation;

pub(crate) enum DocumentRead {
    Hit(RenderRead),
    Miss(Option<StoreKey>),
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
        if let Some(read) = self.state.cache.read(&plan.key, held_head) {
            if !matches!(read.origin, RenderOrigin::HeadSlot) {
                tracing::Span::current().record("cache_hit", true);
            }
            return Ok(DocumentRead::Hit(read));
        }
        let key = self.stored_key(route);
        if let (Some(key), Some(persistence)) = (&key, &self.state.inputs.persistence)
            && let ReadOutcome::Hit(artifact) | ReadOutcome::HitWithStoreFault(artifact) =
                persistence.store.load(key)
        {
            if artifact
                .document
                .as_ref()
                .is_none_or(|document| document.story_render_failure().is_none())
            {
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
        Ok(DocumentRead::Miss(key))
    }

    pub(crate) fn compose_miss(
        &self,
        route: &str,
        key: Option<StoreKey>,
        prepared: Option<PreparedRoot>,
    ) -> Result<RenderRead> {
        let plan = self
            .state
            .plans
            .get(route)
            .ok_or_else(|| absent_route(route))?;
        let entry = &self.state.catalogue.model.entries[plan.entry];
        match document_composition::document(self, plan, entry, prepared, None) {
            Ok(artifact) => {
                if let Some(key) = key {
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
