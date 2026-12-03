//! The display story alone selects the usage rules of a stories entry.

use std::slice;

use serde_json::json;

use crate::axes::EntryKind;
use crate::material;
use crate::public_records::{CatalogueComponent, CatalogueStory};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentRangeTarget, ComponentSlotRecord,
};
use crate::wire_props;

use super::usage_context_tests::fixture;
use super::validate;

fn with_obsolete_story_flag(component: &CatalogueComponent) -> CatalogueComponent {
    let mut record = serde_json::to_value(component).unwrap();
    record["fromStories"] = json!(true);
    serde_json::from_value(record).unwrap()
}

fn story() -> CatalogueStory {
    CatalogueStory {
        name: "Default".into(),
        url: None,
    }
}

#[test]
fn story_uses_keep_the_path_segment_and_verify_props_without_the_story_schema() {
    let (mut usage, mut components, details) = fixture();
    let props = serde_json::from_value(json!({"outsideStory": true})).unwrap();
    let CatalogueUsage::Ready { instances, .. } = &mut usage else {
        unreachable!()
    };
    instances[0].props = wire_props::encode(&props);
    instances[0].props_key = material::props_key(&props);
    let ordinary = with_obsolete_story_flag(&components[0]);
    let result = validate(
        &usage,
        EntryKind::Screen,
        slice::from_ref(&ordinary),
        &details,
    );
    assert!(
        matches!(
            result,
            Err(ReadError::Contract {
                message: ContractViolation::UsageProps,
                ..
            })
        ),
        "expected UsageProps for a record without story, got {result:?}"
    );

    let component = components[0].fields_mut();
    component.story = Some(story());
    component.entry.path = "components/Action_Button".into();
    let CatalogueUsage::Ready {
        instances, ranges, ..
    } = &mut usage
    else {
        unreachable!()
    };
    let instance = &mut instances[0];
    instance.component_id = component.entry.path.clone();
    instance.id = "Action_Button-save-2".into();
    instance.key = material::instance_key(&instance.owner, None, &instance.id);
    ranges[0].target = ComponentRangeTarget::Instance {
        instance_key: instance.key.clone(),
    };
    validate(&usage, EntryKind::Screen, &components, &details).unwrap();
    let CatalogueUsage::Ready { instances, .. } = &mut usage else {
        unreachable!()
    };
    instances[0].props.clear();
    assert!(matches!(
        validate(&usage, EntryKind::Screen, &components, &details),
        Err(ReadError::Contract {
            message: ContractViolation::UsageKey,
            ..
        })
    ));
}

#[test]
fn implicit_slots_require_a_story_component() {
    let (mut usage, mut components, details) = fixture();
    let CatalogueUsage::Ready {
        instances, slots, ..
    } = &mut usage
    else {
        unreachable!()
    };
    let name = "children-save";
    let instance_key = instances[0].key.clone();
    slots.push(ComponentSlotRecord {
        key: material::slot_key(&instance_key, name),
        instance_key,
        name: name.into(),
        owner: ComponentInputOwner::Entry,
        source_slot_key: None,
    });
    let ordinary = with_obsolete_story_flag(&components[0]);
    let result = validate(
        &usage,
        EntryKind::Screen,
        slice::from_ref(&ordinary),
        &details,
    );
    assert!(
        matches!(
            result,
            Err(ReadError::Contract {
                message: ContractViolation::UsageReference,
                ..
            })
        ),
        "expected UsageReference for a record without story, got {result:?}"
    );
    components[0].fields_mut().story = Some(story());
    validate(&usage, EntryKind::Screen, &components, &details).unwrap();
}
