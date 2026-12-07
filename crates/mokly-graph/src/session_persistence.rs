//! Serve document identity and final-validation write admission.

use mokly_model::catalogue::EntryContent;

use crate::document_store::StoreKey;
use crate::key::NodeKey;
use crate::planning;
use crate::session::Session;
use crate::workers::ValidatedView;

impl Session {
    /// Record a successful view's closure and offer its fresh document after complete validation.
    pub fn retain_validated_view(&self, view: ValidatedView) {
        if let Some(plan) = self.state.plans.get(&view.route) {
            for path in view.closure {
                self.state.inputs.closures.record(&plan.key.0, &path);
            }
            self.offer_document(&view.route);
        }
    }

    /// Probe the complete persistent identity without restoring the indexed document.
    pub(crate) fn has_stored_document(&self, route: &str) -> bool {
        self.state
            .inputs
            .persistence
            .as_ref()
            .is_some_and(|persistence| {
                self.stored_key(route)
                    .is_some_and(|key| persistence.store.contains(&key))
                    || self
                        .head_stored_key(route)
                        .is_some_and(|key| persistence.store.contains(&key))
            })
    }

    pub(crate) fn stored_key(&self, route: &str) -> Option<StoreKey> {
        let document = self.state.cache.side_key(&self.state.plans[route].key);
        self.stored_key_for(route, &document)
    }

    pub(crate) fn head_stored_key(&self, route: &str) -> Option<StoreKey> {
        self.state
            .cache
            .is_base()
            .then(|| self.stored_key_for(route, &self.state.plans[route].key))
            .flatten()
    }

    fn stored_key_for(&self, route: &str, document: &NodeKey) -> Option<StoreKey> {
        let persistence = self.state.inputs.persistence.as_ref()?;
        let native = persistence.store.identity()?;
        let catalogue = &self.state.catalogue;
        let entry = &catalogue.model.entries[self.state.plans[route].entry];
        let parent = entry
            .metadata
            .variant_of
            .as_ref()
            .unwrap_or(&entry.metadata.path);
        let javascript = !matches!(entry.content, EntryContent::Document { .. })
            && (catalogue.javascript.entries.contains_key(parent)
                || !catalogue.javascript.entries.is_empty()
                    && planning::components(&entry.metadata.path, catalogue)
                        .iter()
                        .any(|path| catalogue.javascript.entries.contains_key(path)));
        let extra = if javascript {
            persistence.javascript.as_deref()?
        } else {
            ""
        };
        Some(StoreKey::new(
            document,
            &format!("{}:{native}{extra}", native.len()),
        ))
    }

    pub(crate) fn offer_document(&self, route: &str) {
        let key = self
            .state
            .fresh
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(&self.state.plans[route].key.0);
        if let (Some(key), Some(persistence)) = (key, &self.state.inputs.persistence) {
            let document = self.state.cache.side_key(&self.state.plans[route].key);
            persistence.store.offer(key, document);
        }
    }
}
