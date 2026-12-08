//! Fragment records accept canonical wire props whose keys sort differently in
//! UTF-8 and UTF-16, and reject a props key that the props do not give or props
//! that fail the canonical decode.

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::EntryContent;
use mokly_model::material::instance_key;
use mokly_model::usage::{ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props;

use crate::diagnostic_code::Code;
use crate::error::HtmlError;
use crate::fragment::Fragment;
use crate::fragment_validation;
use crate::support;

/// A catalogue whose `components/js` entry comes from stories, so that the
/// check compares the keys and skips the schema of the props.
fn story_catalogue() -> PreparedCatalogue {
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
    catalogue
}

fn record(id: &str, props: wire_props::ComponentWireProps, key: &str) -> ComponentInstanceRecord {
    ComponentInstanceRecord {
        key: instance_key(&ComponentInputOwner::Entry, None, id),
        id: id.into(),
        component_id: "components/js".into(),
        owner: ComponentInputOwner::Entry,
        slot_key: None,
        order: 0,
        props,
        props_key: key.into(),
        source: None,
    }
}

fn check(instance: ComponentInstanceRecord) -> crate::error::Result<()> {
    let fragment = Fragment {
        instances: vec![instance],
        ..Default::default()
    };
    fragment_validation::records(&fragment, &story_catalogue())
}

#[test]
fn fragment_records_accept_wire_props_with_utf16_order_and_negative_zero() {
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
    let instance = record(
        "utf16",
        props,
        "aa6f90204d655117274f912731c8885f6516e116d782ede121152994481c1406",
    );
    check(instance.clone()).unwrap();

    let mut wrong = instance;
    wrong.props_key = "0".repeat(64);
    let error = check(wrong).unwrap_err();
    assert!(
        error
            .to_string()
            .contains("forged fragment instance metadata")
    );
}

#[test]
fn fragment_records_reject_props_that_fail_the_decode_with_their_own_key() {
    // The key is the SHA-256 of `["object",[["label",["number","1.0"]]]]`, so
    // only the canonical decode, which rejects "1.0", can reject the record.
    let props = wire_props::ComponentWireProps::from([(
        "label".into(),
        wire_props::ComponentWireValue::Number(wire_props::NumberTag::Value, "1.0".into()),
    )]);
    let instance = record(
        "decode",
        props,
        "15c3cc799890d53a2c3ec4b1c9c2504672bd798f868781fe3282ff3cacee1d14",
    );
    let result = check(instance);
    assert!(
        matches!(
            &result,
            Err(HtmlError::Invalid { code: Code::BuildInvalid, message, .. })
                if message == "forged fragment instance metadata"
        ),
        "a record whose props fail the decode must fail as forged: {result:?}"
    );
}
