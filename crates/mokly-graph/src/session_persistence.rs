//! Serve document identity and final-validation write admission.

use std::sync::Arc;

use mokly_model::catalogue::EntryContent;

use crate::cache::Artifact;
use crate::document_store::{DocumentStore, ReadOutcome, StoreKey};
use crate::planning;
use crate::session::Session;
use crate::workers::ValidatedView;

/// The store keys of one view. A base reads the document of an equal head view before its own.
pub(crate) struct StoredKeys {
    head: Option<StoreKey>,
    pub(crate) own: StoreKey,
}

impl StoredKeys {
    /// The keys that this side may read, in read order.
    fn eligible(&self) -> impl Iterator<Item = &StoreKey> {
        self.head.iter().chain([&self.own])
    }

    fn contained(&self, store: &dyn DocumentStore) -> bool {
        self.eligible().any(|key| store.contains(key))
    }

    /// Only an indexed head document costs a base another counted lookup.
    pub(crate) fn load(&self, store: &dyn DocumentStore) -> Option<Arc<Artifact>> {
        self.eligible()
            .filter(|key| *key == &self.own || store.contains(key))
            .find_map(|key| match store.load(key) {
                ReadOutcome::Hit(artifact) | ReadOutcome::HitWithStoreFault(artifact) => {
                    Some(artifact)
                }
                _ => None,
            })
    }
}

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
                self.stored_keys(route)
                    .is_some_and(|keys| keys.contained(persistence.store.as_ref()))
            })
    }

    pub(crate) fn stored_keys(&self, route: &str) -> Option<StoredKeys> {
        if !self.state.cache.holds() {
            return None;
        }
        let persistence = self.state.inputs.persistence.as_ref()?;
        let native = persistence.store.identity()?;
        let plan = &self.state.plans[route];
        let catalogue = &self.state.catalogue;
        let entry = &catalogue.model.entries[plan.entry];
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
        let build = format!("{}:{native}{extra}", native.len());
        let entry = self.state.cache.entry_key(&plan.key);
        Some(StoredKeys {
            head: (entry != plan.key).then(|| StoreKey::new(&plan.key, &build)),
            own: StoreKey::new(&entry, &build),
        })
    }

    pub(crate) fn offer_document(&self, route: &str) {
        let document = &self.state.plans[route].key;
        let key = self
            .state
            .fresh
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(&document.0)
            .filter(|_| self.state.cache.holds());
        if let (Some(key), Some(persistence)) = (key, &self.state.inputs.persistence) {
            persistence
                .store
                .offer(key, self.state.cache.entry_key(document));
        }
    }
}
