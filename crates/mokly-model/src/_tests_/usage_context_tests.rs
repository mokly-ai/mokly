//! Material digest, schema, graph, source, order, and physical root rejection.

use crate::axes::EntryKind;
use crate::material;
use crate::public_detail::EntryDetail;
use crate::readers;
use crate::readers::reader_fixtures::current_details;
use crate::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget,
};
use crate::wire_decode;

use super::validate;

pub(super) fn fixture() -> (
    CatalogueUsage,
    Vec<crate::public_records::CatalogueComponent>,
    std::collections::BTreeMap<String, EntryDetail>,
) {
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let component = index.components[0].fields();
    let details = current_details();
    let saved = details[&component.entry.path].props.as_ref().unwrap();
    let props = wire_decode::decode(saved).unwrap();
    let key = material::instance_key(&ComponentInputOwner::Entry, None, "action");
    let usage = CatalogueUsage::Ready {
        instances: vec![ComponentInstanceRecord {
            key: key.clone(),
            id: "action".into(),
            component_id: component.entry.path.clone(),
            owner: ComponentInputOwner::Entry,
            slot_key: None,
            order: 0,
            props: saved.clone(),
            props_key: material::props_key(&props),
            source: None,
        }],
        slots: vec![],
        ranges: vec![ComponentRangeRecord {
            id: "r-0".into(),
            target: ComponentRangeTarget::Instance { instance_key: key },
            parent_id: None,
        }],
    };
    (usage, index.components, details)
}

#[test]
fn explicit_instance_ids_follow_shared_kebab_cases_without_device_restrictions() {
    #[derive(serde::Deserialize)]
    struct Cases {
        instances: Vec<Case>,
    }
    #[derive(serde::Deserialize)]
    struct Case {
        value: String,
        valid: bool,
    }
    let cases: Cases = serde_json::from_str(include_str!(
        "../../../../packages/viewer/tests/fixtures/author-checks/navigation.json"
    ))
    .unwrap();
    for case in cases.instances {
        let (mut usage, components, details) = fixture();
        let CatalogueUsage::Ready {
            instances, ranges, ..
        } = &mut usage
        else {
            unreachable!()
        };
        let instance = &mut instances[0];
        instance.id = case.value.clone();
        instance.key = material::instance_key(&instance.owner, None, &instance.id);
        ranges[0].target = ComponentRangeTarget::Instance {
            instance_key: instance.key.clone(),
        };
        let rejected = match validate(&usage, EntryKind::Screen, &components, &details) {
            Ok(()) => false,
            Err(crate::readers::ReadError::Contract {
                message: crate::read_contract::ContractViolation::UsageKey,
                ..
            }) => true,
            Err(error) => panic!("unexpected rejection: {error}"),
        };
        assert_eq!(rejected, !case.valid, "{}", case.value);
    }
}

#[test]
fn derived_instance_ids_keep_the_component_path_spelling() {
    let (usage, mut components, mut details) = fixture();
    let component = components[0].fields_mut();
    let mut parent = details.remove(&component.entry.path).unwrap();
    component.entry.path = "components/Action_Button".into();
    parent.entry.path = component.entry.path.clone();
    details.insert(parent.entry.path.clone(), parent);
    for id in ["Action_Button", "Action_Button-2", "Action_Button-save-2"] {
        let mut candidate = usage.clone();
        let CatalogueUsage::Ready {
            instances, ranges, ..
        } = &mut candidate
        else {
            unreachable!()
        };
        let instance = &mut instances[0];
        instance.component_id = components[0].fields().entry.path.clone();
        instance.id = id.into();
        instance.key = material::instance_key(&instance.owner, None, id);
        ranges[0].target = ComponentRangeTarget::Instance {
            instance_key: instance.key.clone(),
        };
        assert_eq!(
            validate(&candidate, EntryKind::Screen, &components, &details)
                .map_err(|error| error.to_string()),
            Ok(()),
            "{id}"
        );
    }
}

#[test]
fn recorded_material_requires_matching_keys_schema_and_complete_regions() {
    let (usage, components, details) = fixture();
    validate(&usage, EntryKind::Screen, &components, &details).unwrap();
    for mutation in 0..9 {
        let mut candidate = usage.clone();
        let CatalogueUsage::Ready {
            instances, ranges, ..
        } = &mut candidate
        else {
            unreachable!()
        };
        match mutation {
            0 => instances[0].key = "0".repeat(64),
            1 => instances[0].props_key = "0".repeat(64),
            2 => instances[0].props.clear(),
            3 => instances[0].order = 1,
            4 => instances[0].component_id = "absent".into(),
            5 => {
                instances[0].source = Some(crate::usage::ComponentSourceLocation {
                    path: "../escape".into(),
                    line: 1,
                    column: 1,
                })
            }
            6 => instances.push(instances[0].clone()),
            7 => ranges.clear(),
            _ => ranges[0].parent_id = Some("r-0".into()),
        }
        assert!(
            validate(&candidate, EntryKind::Screen, &components, &details).is_err(),
            "mutation {mutation}"
        );
    }
    assert!(validate(&usage, EntryKind::Component, &components, &details).is_err());
}

#[test]
fn slot_forwarding_cycles_and_missing_input_owners_are_rejected() {
    let (mut usage, mut components, details) = fixture();
    components[0].fields_mut().slots = vec!["content".into()];
    let CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    } = &mut usage
    else {
        unreachable!()
    };
    let mut second = instances[0].clone();
    second.id = "second".into();
    second.key = material::instance_key(&second.owner, None, &second.id);
    second.order = 1;
    ranges.push(ComponentRangeRecord {
        id: "r-1".into(),
        target: ComponentRangeTarget::Instance {
            instance_key: second.key.clone(),
        },
        parent_id: None,
    });
    instances.push(second);
    let first_slot = material::slot_key(&instances[0].key, "content");
    let second_slot = material::slot_key(&instances[1].key, "content");
    for (instance, key, earlier) in [
        (&instances[0], &first_slot, &second_slot),
        (&instances[1], &second_slot, &first_slot),
    ] {
        slots.push(crate::usage::ComponentSlotRecord {
            key: key.clone(),
            instance_key: instance.key.clone(),
            name: "content".into(),
            owner: ComponentInputOwner::Entry,
            source_slot_key: Some(earlier.clone()),
        });
    }
    instances.sort_by(|a, b| a.key.cmp(&b.key));
    slots.sort_by(|a, b| a.key.cmp(&b.key));
    assert!(matches!(
        validate(&usage, EntryKind::Screen, &components, &details),
        Err(crate::readers::ReadError::Contract {
            message: crate::read_contract::ContractViolation::UsageCycle,
            ..
        })
    ));
    let (mut usage, components, details) = fixture();
    let CatalogueUsage::Ready {
        instances, ranges, ..
    } = &mut usage
    else {
        unreachable!()
    };
    instances[0].owner = ComponentInputOwner::Instance {
        instance_key: "d".repeat(64),
    };
    instances[0].key = material::instance_key(&instances[0].owner, None, &instances[0].id);
    ranges[0].target = ComponentRangeTarget::Instance {
        instance_key: instances[0].key.clone(),
    };
    assert!(matches!(
        validate(&usage, EntryKind::Screen, &components, &details),
        Err(crate::readers::ReadError::Contract {
            message: crate::read_contract::ContractViolation::UsageReference,
            ..
        })
    ));
}
