//! Side-specific instance projection from story recipes and supplied slots.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_html::composition::Composed;
use mokly_html::tree::{self, Node, RegionKind};
use mokly_model::catalogue::EntryContent;
use mokly_model::usage::{CatalogueUsage, ComponentRangeTarget};

pub(crate) type Transparency = [ComponentPolicy; 2];

#[derive(Default)]
pub(crate) struct ComponentPolicy {
    without_slots: Arc<BTreeSet<String>>,
    stories: BTreeSet<String>,
}

#[derive(Clone, Default, Eq, PartialEq)]
pub(crate) struct ViewTransparency {
    components: Arc<BTreeSet<String>>,
    instances: Arc<BTreeSet<String>>,
}

impl ViewTransparency {
    pub(crate) fn contains(&self, key: &str, path: &str) -> bool {
        self.components.contains(path) || self.instances.contains(key)
    }
}

pub(crate) fn transparent(catalogue: &PreparedCatalogue) -> ComponentPolicy {
    let javascript = &catalogue.javascript;
    let without_slots = javascript
        .generation
        .iter()
        .flat_map(|generation| generation.story_registrations.iter())
        .filter(|registration| !registration.content_slots)
        .filter_map(|registration| javascript.bindings.get(&registration.handle))
        .map(|binding| binding.path.clone())
        .collect();
    let stories = catalogue
        .model
        .entries
        .iter()
        .filter(|entry| {
            entry.metadata.variant_of.is_none()
                && matches!(
                    entry.content,
                    EntryContent::Component {
                        from_stories: true,
                        ..
                    }
                )
        })
        .map(|entry| entry.metadata.path.clone())
        .collect();
    ComponentPolicy {
        without_slots: Arc::new(without_slots),
        stories,
    }
}

impl ComponentPolicy {
    pub(crate) fn cache_identity(&self) -> (&BTreeSet<String>, &BTreeSet<String>) {
        (&self.without_slots, &self.stories)
    }

    pub(crate) fn for_usage(&self, usage: &CatalogueUsage) -> ViewTransparency {
        ViewTransparency {
            components: self.without_slots.clone(),
            instances: Arc::new(self.uses_with_unplaced_slots(usage)),
        }
    }

    fn uses_with_unplaced_slots(&self, usage: &CatalogueUsage) -> BTreeSet<String> {
        let CatalogueUsage::Ready {
            instances,
            slots,
            ranges,
        } = usage
        else {
            return BTreeSet::new();
        };
        if self.stories.is_empty() || slots.is_empty() {
            return BTreeSet::new();
        }
        let placed: BTreeSet<_> = ranges
            .iter()
            .filter_map(|range| match &range.target {
                ComponentRangeTarget::Slot { slot_key } => Some(slot_key),
                _ => None,
            })
            .collect();
        let receivers: BTreeSet<_> = slots
            .iter()
            .filter(|slot| !placed.contains(&slot.key))
            .map(|slot| &slot.instance_key)
            .collect();
        instances
            .iter()
            .filter(|instance| {
                receivers.contains(&instance.key) && self.stories.contains(&instance.component_id)
            })
            .map(|instance| instance.key.clone())
            .collect()
    }
}

pub(crate) fn same_for(document: &Composed, [before, after]: &Transparency) -> bool {
    let before = before.for_usage(&document.usage);
    let after = after.for_usage(&document.usage);
    before == after
        || tree::walk(&document.tree).all(|node| match node {
            Node::Region { region, .. } => match &region.kind {
                RegionKind::Instance { key, path, .. } => {
                    before.contains(key, path) == after.contains(key, path)
                }
                _ => true,
            },
            _ => true,
        })
}

#[cfg(test)]
#[path = "_tests_/instance_policy_tests.rs"]
mod instance_policy_tests;
