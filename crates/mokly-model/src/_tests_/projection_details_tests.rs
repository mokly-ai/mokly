//! A current component variant's detail holds its complete own controls only when they differ
//! from its parent's, and never the schema or the control order.

use serde_json::{Value, json};

use crate::axes::ColorScheme;
use crate::catalogue::{
    CatalogueModel, EntryContent, EntryMetadata, ModelEntry, SourceLocation, VisualEntry,
};
use crate::projection::{Publication, index, pending_details};
use crate::public_metadata::ChangesStatus;

/// The complete controls of one family member: the `label` control shows `label`, and the
/// `count` control is the same for each member.
fn controls(label: &str) -> Value {
    json!({
        "label": {"kind":"text","label":label},
        "count": {"kind":"number","minimum":0,"step":1},
    })
}

fn component(path: &str, variant_of: Option<&str>, label: &str) -> ModelEntry {
    ModelEntry {
        metadata: EntryMetadata {
            path: path.into(),
            title: path.into(),
            description: String::new(),
            tags: vec![],
            rationale: None,
            related_docs: vec![],
            moved_from: None,
            moved_from_source: None,
            variant_of: variant_of.map(str::to_owned),
            is_index: false,
            root_index: 0,
            source: SourceLocation {
                path: "specs/card.stories.tsx".into(),
                line: 1,
                column: 1,
                export: None,
            },
        },
        content: EntryContent::Component {
            visual: VisualEntry {
                color_schemes: vec![ColorScheme::Light],
                prop_schema: serde_json::from_value(json!({"type":"object",
                    "additionalProperties":false,"properties":{"label":{"type":"string"},
                    "count":{"type":"integer","minimum":0}}}))
                .unwrap(),
                props: serde_json::from_value(json!({"label":"Open","count":1})).unwrap(),
                controls: serde_json::from_value(controls(label)).unwrap(),
                control_order: vec!["label".into(), "count".into()],
            },
            element: None,
            slots: vec![],
            supplied_slots: vec![],
            from_stories: true,
            story: None,
        },
    }
}

#[test]
fn a_component_variant_holds_its_complete_own_controls_only_when_they_differ_from_its_parents() {
    let model = CatalogueModel {
        entries: vec![
            component("card", None, "Label"),
            component("card/story", Some("card"), "Story label"),
            component("card/plain", Some("card"), "Label"),
        ],
        folders: vec![],
        sources: vec![],
        color_schemes: vec![ColorScheme::Light],
    };
    let state = Publication {
        config_path: "mokly.config.json".into(),
        deployment_id: "a".repeat(64),
        revision: 1,
        base: None,
        changes_status: ChangesStatus::Disabled,
        live_generation: None,
    };
    let details = pending_details(&model, &index(&model, &[], &state), &[]);
    let fields: Vec<_> = ["card", "card/story", "card/plain"]
        .into_iter()
        .map(|path| {
            let detail = serde_json::to_value(&details[path]).unwrap();
            let field = |name: &str| detail.get(name).cloned();
            (
                path,
                field("propSchema").is_some(),
                field("controls"),
                field("controlOrder"),
            )
        })
        .collect();
    let parent = Some(controls("Label"));
    let story = Some(controls("Story label"));
    assert_eq!(
        fields,
        [
            ("card", true, parent, Some(json!(["label", "count"]))),
            ("card/story", false, story, None::<Value>),
            ("card/plain", false, None, None),
        ]
    );
}
