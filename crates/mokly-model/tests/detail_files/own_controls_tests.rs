//! A component variant's own controls survive its family file, and a copy of the head's
//! controls writes no field.

use mokly_model::detail_encoding::{FamilyOutput, family};
use mokly_model::readers;
use serde_json::{Value, json};

use super::family::component;

#[test]
fn a_variants_own_controls_survive_the_family_file_and_a_copy_writes_nothing() {
    let head = json!({"label":{"kind":"text","label":"Label"}});
    let own = json!({"label":{"kind":"text","label":"Story label","maxLength":8}});
    let mut parent = component("card", true);
    parent.prop_schema = Some(
        serde_json::from_value(json!({"type":"object","additionalProperties":false,
            "properties":{"label":{"type":"string"}}}))
        .unwrap(),
    );
    parent.controls = Some(serde_json::from_value(head.clone()).unwrap());
    parent.control_order = Some(vec!["label".into()]);
    let mut story = component("card/story", false);
    story.controls = Some(serde_json::from_value(own.clone()).unwrap());
    let mut copy = component("card/copy", false);
    copy.controls = parent.controls.clone();

    let encoded = family(&[&parent, &story, &copy], FamilyOutput::Build, &|_| {})
        .map_err(|error| error.to_string());
    let wire = encoded.as_ref().map(|encoded| {
        let wire: Value = serde_json::from_slice(&encoded.bytes).unwrap();
        let entries: Vec<_> = wire["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|entry| entry.get("controls").cloned())
            .collect();
        (wire["controls"].clone(), entries)
    });
    assert_eq!(
        wire,
        Ok((head.clone(), vec![None, Some(own.clone()), None])),
        "the head holds the family's controls, and only the story variant holds its own"
    );

    let text = std::str::from_utf8(&encoded.as_ref().unwrap().bytes).unwrap();
    for read in [readers::detail(text), readers::detail_lenient(text)] {
        let used: Vec<_> = read
            .unwrap()
            .entries()
            .map(|entry| {
                entry
                    .member_controls()
                    .map(|member| serde_json::to_value(member.controls).unwrap())
            })
            .collect();
        assert_eq!(
            used,
            [Some(head.clone()), Some(own.clone()), Some(head.clone())]
        );
    }
}
