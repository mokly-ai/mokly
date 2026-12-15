//! A variant's nested use of its own component is a real consumer.

use crate::axes::{ColorScheme, Viewport};
use crate::projection_usage;
use crate::public_detail::{UsageRow, VisualKind};
use crate::readers;
use crate::readers::reader_fixtures::current_details;
use crate::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};

#[test]
fn variant_slot_self_use_is_retained_and_its_child_is_transitive() {
    let index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let mut details = current_details();
    let variant = details.get_mut("components/action/default").unwrap();
    let instance = ComponentInstanceRecord {
        key: "a".repeat(64),
        id: "nested-action".into(),
        component_id: "components/action".into(),
        owner: ComponentInputOwner::Entry,
        slot_key: Some("c".repeat(64)),
        order: 0,
        props: Default::default(),
        props_key: "d".repeat(64),
        source: None,
    };
    let child = ComponentInstanceRecord {
        key: "b".repeat(64),
        id: "child".into(),
        owner: ComponentInputOwner::Instance {
            instance_key: instance.key.clone(),
        },
        slot_key: None,
        ..instance.clone()
    };
    for view in &mut variant.views {
        view.usage = CatalogueUsage::Ready {
            instances: vec![instance.clone(), child.clone()],
            slots: Vec::new(),
            ranges: Vec::new(),
        };
    }
    let borrowed = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    let workspaces = projection_usage::workspaces(&borrowed, &index);
    let row = UsageRow {
        entry_path: "components/action/default".into(),
        entry_kind: VisualKind::Component,
        title: "Default".into(),
        viewport: Viewport::Mobile,
        color_scheme: ColorScheme::Light,
        instance_key: "a".repeat(64),
        direct: true,
        removed: false,
        comparison_eligible: false,
        instances: 2,
        views: 2,
    };
    assert_eq!(
        workspaces["components/action"].used_by,
        Some(vec![row.clone()])
    );
    assert!(workspaces["components/action/default"].used_by.is_none());
    let variant = details.get_mut("components/action/default").unwrap();
    for view in &mut variant.views {
        view.usage = CatalogueUsage::Ready {
            instances: vec![
                ComponentInstanceRecord {
                    component_id: "components/frame".into(),
                    ..instance.clone()
                },
                child.clone(),
            ],
            slots: Vec::new(),
            ranges: Vec::new(),
        };
    }
    let borrowed = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    assert_eq!(
        projection_usage::workspaces(&borrowed, &index)["components/action"].used_by,
        Some(vec![UsageRow {
            instance_key: "b".repeat(64),
            direct: false,
            instances: 1,
            ..row
        }]),
    );
    details.get_mut("product/browse/home").unwrap().views[0].usage = CatalogueUsage::Unavailable;
    let borrowed = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    assert!(projection_usage::workspaces(&borrowed, &index).is_empty());
}
