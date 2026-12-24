//! Build side-specific projections from existing story and slot records.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_graph::cache::Artifact;
use mokly_html::composition::Composed;
use mokly_html::tree::{Node, Region, RegionKind};
use mokly_model::axes::EntryKind;
use mokly_model::catalogue::{CatalogueModel, EntryContent};
use mokly_model::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget, ComponentSlotRecord,
};

use crate::comparison_resources::Resources;
use crate::projection_tests::support::entry;
use crate::{comparison_documents, instance_policy, view_material};

fn catalogue(from_story: bool) -> PreparedCatalogue {
    let mut story = entry("Story", EntryKind::Component, None);
    if let EntryContent::Component { from_stories, .. } = &mut story.content {
        *from_stories = from_story;
    }
    PreparedCatalogue {
        model: CatalogueModel {
            entries: vec![story, entry("Wrapper", EntryKind::Component, None)],
            folders: vec![],
            sources: vec![],
            color_schemes: vec![],
        },
        inventory: Default::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: BTreeMap::new(),
        prop_validators: BTreeMap::new(),
        javascript: Default::default(),
        dependency_directories: Default::default(),
        warnings: vec![],
    }
}

fn instance(key: &str, component: &str, slot: Option<(&str, bool)>) -> Composed {
    let mut children = vec![Node::Text("Body".into())];
    let instance_id = "r-1".to_owned();
    let mut ranges = vec![ComponentRangeRecord {
        id: instance_id.clone(),
        target: ComponentRangeTarget::Instance {
            instance_key: key.into(),
        },
        parent_id: None,
    }];
    let mut slots = Vec::new();
    if let Some((slot, placed)) = slot {
        slots.push(ComponentSlotRecord {
            key: slot.into(),
            instance_key: key.into(),
            name: "children".into(),
            owner: ComponentInputOwner::Entry,
            source_slot_key: None,
        });
        if placed {
            ranges.push(ComponentRangeRecord {
                id: "r-2".into(),
                target: ComponentRangeTarget::Slot {
                    slot_key: slot.into(),
                },
                parent_id: Some(instance_id.clone()),
            });
            children.push(Node::Region {
                region: Region {
                    id: "r-2".into(),
                    kind: RegionKind::Slot {
                        key: slot.into(),
                        instance_key: key.into(),
                        name: "children".into(),
                        owner: ComponentInputOwner::Entry,
                    },
                },
                children: vec![Node::Text("Content".into())],
            });
        }
    }
    Composed {
        tree: vec![Node::Region {
            region: Region {
                id: instance_id,
                kind: RegionKind::Instance {
                    key: key.into(),
                    path: component.into(),
                    local_id: key.into(),
                    props_key: "props".into(),
                },
            },
            children,
        }],
        usage: CatalogueUsage::Ready {
            instances: vec![ComponentInstanceRecord {
                key: key.into(),
                component_id: component.into(),
                id: key.into(),
                owner: ComponentInputOwner::Entry,
                slot_key: None,
                order: 0,
                props: Default::default(),
                props_key: "props".into(),
                source: None,
            }],
            slots,
            ranges,
        },
        warnings: vec![],
        resources: vec![],
        components: vec![component.into()],
        links: vec![],
    }
}

#[test]
fn each_side_checks_its_own_story_slot_placements() {
    let before = instance("use", "Story", Some(("slot", false)));
    let after = instance("use", "Story", Some(("slot", true)));
    let catalogue = catalogue(true);
    let (left, right) = view_material::projections(
        &before,
        &after,
        ["", ""],
        &BTreeMap::new(),
        &BTreeMap::new(),
        &[&catalogue, &catalogue].map(instance_policy::transparent),
        &BTreeSet::new(),
    );
    assert!(!left.folds_instance("use", "Story"));
    assert!(right.folds_instance("use", "Story"));
}

#[test]
fn unplaced_slots_only_unfold_story_uses() {
    let catalogue = catalogue(true);
    for (key, path, slot, folds) in [
        ("unused", "Story", Some(("unused-slot", false)), false),
        ("used", "Story", Some(("used-slot", true)), true),
        ("nested", "Story", None, true),
        ("wrapper", "Wrapper", Some(("wrapper-slot", false)), true),
    ] {
        let document = instance(key, path, slot);
        let (left, _) = view_material::projections(
            &document,
            &document,
            ["", ""],
            &BTreeMap::new(),
            &BTreeMap::new(),
            &[&catalogue, &catalogue].map(instance_policy::transparent),
            &BTreeSet::new(),
        );
        assert_eq!(left.folds_instance(key, path), folds, "{key}");
    }
}

#[test]
fn equal_documents_check_the_story_status_of_an_unplaced_use() {
    let artifact = Arc::new(Artifact {
        bytes: Vec::new(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(instance("use", "Story", Some(("slot", false)))),
    });
    let view = comparison_documents::prepare(
        [Some(artifact.clone()), Some(artifact)],
        Resources {
            before: Default::default(),
            after: Default::default(),
            aliases: BTreeMap::new(),
        },
        [None, None],
        &BTreeMap::new(),
        false,
        true,
        &[&catalogue(false), &catalogue(true)].map(instance_policy::transparent),
    );
    assert!(view.material.unwrap().changed);
}
