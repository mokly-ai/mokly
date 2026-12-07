//! One ordinary cache/store read shared by foreground and background composition.

use std::sync::Arc;

use mokly_html::prepared_root::PreparedRoot;

use crate::cache::Artifact;
use crate::cache_handle::{RenderOrigin, RenderRead};
use crate::document_composition;
use crate::document_store::{ReadOutcome, StoreKey};
use crate::error::{GraphError, Result, invalid};
use crate::session::Session;
use crate::session_render::record_axes;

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
            .ok_or_else(|| invalid(route, "document route is absent from this generation"))?;
        record_axes(plan);
        if let Some(read) = self.state.cache.read(&plan.key, held_head) {
            if !matches!(read.origin, RenderOrigin::HeadSlot) {
                tracing::Span::current().record("cache_hit", true);
            }
            return Ok(DocumentRead::Hit(read));
        }
        let key = self.stored_key(route);
        if let Some(persistence) = &self.state.inputs.persistence {
            if let Some(head_key) = self.head_stored_key(route)
                && persistence.store.contains(&head_key)
                && let Some(read) = self.stored_hit(route, &head_key)
            {
                return Ok(DocumentRead::Hit(read));
            }
            if let Some(key) = &key
                && let Some(read) = self.stored_hit(route, key)
            {
                return Ok(DocumentRead::Hit(read));
            }
        }
        Ok(DocumentRead::Miss(key))
    }

    fn stored_hit(&self, route: &str, key: &StoreKey) -> Option<RenderRead> {
        let (ReadOutcome::Hit(artifact) | ReadOutcome::HitWithStoreFault(artifact)) =
            self.state.inputs.persistence.as_ref()?.store.load(key)
        else {
            return None;
        };
        let plan = &self.state.plans[route];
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
        Some(RenderRead::local(artifact))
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
            .ok_or_else(|| invalid(route, "document route is absent from this generation"))?;
        let entry = &self.state.catalogue.model.entries[plan.entry];
        match document_composition::document(self, plan, entry, prepared) {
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
}
