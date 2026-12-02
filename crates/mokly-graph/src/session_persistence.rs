//! Document identity and final-validation write admission.

use mokly_html::links::Reference;
use mokly_model::catalogue::EntryContent;

use crate::document_store::StoreKey;
use crate::planning;
use crate::session::Session;

impl Session {
    /// Fragment links need the side's anchor inventory before the offer can proceed.
    pub(crate) fn offer_captured_document(&self, route: &str, links: &[Reference]) {
        if self.writes_during_capture() && links.iter().all(|link| link.fragment.is_none()) {
            self.offer_document(route);
        }
    }

    /// Remember that the side validated this route, so a checked rerender can be offered.
    pub(crate) fn offer_validated_document(&self, route: &str) {
        if self.writes_during_capture() {
            self.state
                .validated_closures
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .insert(route.to_owned());
        }
        self.offer_document(route);
    }

    /// Offer a checked rerender when the route has already passed side validation.
    pub(crate) fn offer_comparison_document(&self, route: &str) {
        let validated = self
            .state
            .validated_closures
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .contains(route);
        if validated {
            self.offer_document(route);
        }
    }

    pub(crate) fn writes_during_capture(&self) -> bool {
        self.state
            .inputs
            .persistence
            .as_ref()
            .is_some_and(|persistence| persistence.store.writes_during_capture())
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
            })
    }

    pub(crate) fn stored_key(&self, route: &str) -> Option<StoreKey> {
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
        Some(StoreKey::new(
            &plan.key,
            &format!("{}:{native}{extra}", native.len()),
        ))
    }

    pub(crate) fn take_fresh_key(&self, route: &str) -> Option<StoreKey> {
        self.state
            .fresh
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(&self.state.plans[route].key.0)
    }

    fn offer_document(&self, route: &str) {
        if let (Some(key), Some(persistence)) =
            (self.take_fresh_key(route), &self.state.inputs.persistence)
        {
            persistence
                .store
                .offer(key, self.state.plans[route].key.clone());
        }
    }
}
