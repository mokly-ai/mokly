//! Fragment records accept canonical wire props whose keys sort differently in
//! UTF-8 and UTF-16, and reject a props key that the props do not give.

use mokly_model::catalogue::EntryContent;
use mokly_model::material::instance_key;
use mokly_model::usage::{ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props;

use crate::fragment::Fragment;
use crate::fragment_validation;
use crate::support;

#[test]
fn fragment_records_accept_wire_props_with_utf16_order_and_negative_zero() {
    let mut catalogue = support::prepared("<p>Home</p>");
    let component = catalogue
        .model
        .entries
        .iter_mut()
        .find(|entry| entry.metadata.path == "components/js")
        .unwrap();
    if let EntryContent::Component { from_stories, .. } = &mut component.content {
        *from_stories = true;
    }
    let props = wire_props::ComponentWireProps::from([
        (
            "｡".into(),
            wire_props::ComponentWireValue::Object(
                wire_props::ObjectTag::Value,
                vec![
                    (
                        "10".into(),
                        wire_props::ComponentWireValue::Number(
                            wire_props::NumberTag::Value,
                            "2".into(),
                        ),
                    ),
                    (
                        "2".into(),
                        wire_props::ComponentWireValue::Number(
                            wire_props::NumberTag::Value,
                            "1".into(),
                        ),
                    ),
                ],
            ),
        ),
        (
            "😀".into(),
            wire_props::ComponentWireValue::Number(wire_props::NumberTag::Value, "-0".into()),
        ),
    ]);
    let key = instance_key(&ComponentInputOwner::Entry, None, "utf16");
    let instance = ComponentInstanceRecord {
        key,
        id: "utf16".into(),
        component_id: "components/js".into(),
        owner: ComponentInputOwner::Entry,
        slot_key: None,
        order: 0,
        props,
        props_key: "aa6f90204d655117274f912731c8885f6516e116d782ede121152994481c1406".into(),
        source: None,
    };
    let fragment = Fragment {
        instances: vec![instance.clone()],
        ..Default::default()
    };
    fragment_validation::records(&fragment, &catalogue).unwrap();

    let mut wrong = instance;
    wrong.props_key = "0".repeat(64);
    let fragment = Fragment {
        instances: vec![wrong],
        ..Default::default()
    };
    let error = fragment_validation::records(&fragment, &catalogue).unwrap_err();
    assert!(
        error
            .to_string()
            .contains("forged fragment instance metadata")
    );
}
