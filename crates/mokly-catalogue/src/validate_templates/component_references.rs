//! Record the registered literal calls from checked template markup across branches.

use std::collections::{BTreeMap, BTreeSet};

use crate::preparation::PreparedCatalogue;

#[derive(Debug, Default)]
pub(crate) struct ComponentReferences {
    pub(super) bodies: BTreeMap<String, BTreeSet<String>>,
    pub(super) saved_slots: BTreeMap<String, BTreeMap<String, BTreeSet<String>>>,
    pub(super) computed_tag_names: BTreeSet<String>,
}

impl PreparedCatalogue {
    /// Registered components called by literal tag names in a discovered entry body.
    pub fn body_component_references(&self, path: &str) -> Option<&BTreeSet<String>> {
        self.inventory
            .component_references
            .as_ref()?
            .bodies
            .get(path)
    }

    /// Registered components called by literal tag names in a discovered saved slot.
    pub fn saved_slot_component_references(
        &self,
        variant_path: &str,
        slot: &str,
    ) -> Option<&BTreeSet<String>> {
        self.inventory
            .component_references
            .as_ref()?
            .saved_slots
            .get(variant_path)?
            .get(slot)
    }

    /// Whether discovery saw a computed start-tag name in an entry body or saved slot.
    /// The key is the body source path or the engine name of the saved slot.
    pub fn has_computed_template_tag(&self, name: &str) -> bool {
        self.inventory
            .component_references
            .as_ref()
            .is_some_and(|references| references.computed_tag_names.contains(name))
    }
}
