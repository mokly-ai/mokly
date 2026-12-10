//! The base catalogue and the source edits of the detail sharing oracle.

use mokly_model::catalogue::EntryContent;
use mokly_model::controls;
use serde_json::json;

use super::fixture::Fixture;

/// The default fixture with a screen variant of `one`, and two ordered controls on `two`.
pub(super) fn base() -> Fixture {
    let mut fixture = Fixture::default();
    add_variant(&mut fixture, "one/variant");
    if let EntryContent::Screen { visual, .. } = &mut fixture.entries[1].content {
        visual.prop_schema = serde_json::from_value(json!({
            "type":"object","additionalProperties":false,
            "properties":{"label":{"type":"string"},"size":{"type":"string"}}
        }))
        .unwrap();
        visual.controls = controls::derive(&visual.prop_schema);
        visual.control_order = vec!["label".into(), "size".into()];
    }
    fixture
}

/// Each edit changes the inputs of some details and leaves the others equal.
pub(super) fn edit(fixture: &mut Fixture, base: &Fixture, scenario: &str) {
    match scenario {
        "screen" => {
            fixture
                .html
                .insert("one".into(), "<p>edited module</p>".into());
        }
        "metadata" => fixture.entries[0].metadata.title = "New screen title".into(),
        "ignored-content" => fixture.ignored = "clock two".into(),
        "component" => {
            fixture
                .html
                .insert("badge".into(), "<p class=card>Edited</p>".into());
        }
        "binding" => fixture.label = "New binding title".into(),
        "controls" => {
            if let EntryContent::Screen { visual, .. } = &mut fixture.entries[1].content {
                visual.control_order.reverse();
            }
        }
        "added-entry" => {
            let mut entry = fixture.entries[0].clone();
            entry.metadata.path = "three".into();
            fixture.entries.push(entry);
            fixture
                .html
                .insert("three".into(), "<p>new screen</p>".into());
        }
        "removed-entry" => fixture.entries.retain(|entry| entry.metadata.path != "two"),
        "revert" => *fixture = base.clone(),
        "variant-module" => {
            fixture
                .html
                .insert("one/variant".into(), "<p>edited variant module</p>".into());
        }
        "added-variant" => add_variant(fixture, "one/second"),
        "swapped-variants" => {
            let position = |path: &str| {
                fixture
                    .entries
                    .iter()
                    .position(|entry| entry.metadata.path == path)
                    .unwrap()
            };
            let (first, second) = (position("one/variant"), position("one/second"));
            fixture.entries.swap(first, second);
        }
        "removed-variant" => fixture
            .entries
            .retain(|entry| entry.metadata.path != "one/second"),
        _ => {}
    }
}

/// Add a screen variant of `one`, with a module of its own, after the other entries.
fn add_variant(fixture: &mut Fixture, path: &str) {
    let mut entry = fixture.entries[0].clone();
    entry.metadata.path = path.into();
    entry.metadata.variant_of = Some("one".into());
    fixture.entries.push(entry);
    fixture
        .html
        .insert(path.into(), format!("<p>module {path}</p>"));
}
