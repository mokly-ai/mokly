//! Temporary edits of component instances reach each kind of instance in a view.

use std::sync::Arc;

use mokly_graph::types::RenderGeneration;
use mokly_model::instance_edits::{InstanceEdit, InstanceEdits};
use mokly_model::usage::{CatalogueUsage, ComponentInstanceRecord};
use serde_json::json;

use super::support::Consumer;

const CHIP: &str = "components/chip";
const REACT: &str = "screen/index.mobile.html";
const MIXED: &str = "mixed/index.mobile.html";
const NESTED: &str = "nested/index.mobile.html";

/// A screen whose HTML components hold a chip, and whose React card adds one with `extra`.
fn nested_consumer() -> Consumer {
    let consumer = Consumer::new();
    consumer.write(
        "specs/components/panel.component.html",
        "---\nelement: app-panel\ntitle: Panel\npropSchema:\n  type: object\n  additionalProperties: false\n  required: [heading]\n  properties:\n    heading: { type: string }\n    note: { type: string }\nprops: { heading: Saved }\nslots: [children]\n---\n\n<section><h2>{{heading}}</h2><i>{{note}}</i><app-chip label=\"Panel chip\"></app-chip><slot></slot></section>\n",
    );
    consumer.write(
        "library/card.tsx",
        r#"import { defineComponent } from "@mokly/mokly";

import { chip } from "./chip.js";

export const card = defineComponent({
  element: "app-card",
  title: "Card",
  description: "A component that renders chips.",
  propSchema: {
    type: "object",
    additionalProperties: false,
    properties: { extra: { type: "boolean" } },
  } as const,
  props: {},
  render: (props) => (
    <article>
      <chip.Component label="Card chip" moklyInstance="base" />
      {props.extra ? <chip.Component label="Extra chip" moklyInstance="extra" /> : null}
    </article>
  ),
});
"#,
    );
    consumer.write(
        "specs/components/card.mockup.tsx",
        "export { card } from \"../../library/card.js\";\n",
    );
    consumer.write(
        "specs/nested.screen.html",
        "---\ntitle: Nested\n---\n\n<main><app-panel heading=\"Team\" note=\"Two people\" mokly-instance=\"team\"><b>Slot</b></app-panel><app-card mokly-instance=\"card\"></app-card></main>\n",
    );
    consumer
}

fn edit(component: &str, set: serde_json::Value, unset: &[&str]) -> InstanceEdit {
    InstanceEdit {
        component_path: component.into(),
        set: serde_json::from_value(set).unwrap(),
        unset: unset.iter().map(|name| (*name).to_owned()).collect(),
    }
}

struct Preview {
    html: String,
    instances: Vec<ComponentInstanceRecord>,
}

impl Preview {
    fn key(&self, id: &str) -> String {
        self.instances
            .iter()
            .find(|instance| instance.id == id)
            .unwrap_or_else(|| panic!("no instance {id}: {:?}", self.instances))
            .key
            .clone()
    }
}

fn preview(
    generation: &Arc<dyn RenderGeneration>,
    route: &str,
    edits: impl IntoIterator<Item = (String, InstanceEdit)>,
) -> Preview {
    let edits = InstanceEdits::from_iter(edits);
    let props = if route == REACT {
        serde_json::from_value(json!({"label":"Hello"})).unwrap()
    } else {
        Default::default()
    };
    let artifact = generation
        .render_props(route, &props, &edits)
        .unwrap()
        .artifact;
    let CatalogueUsage::Ready { instances, .. } = artifact.document.as_ref().unwrap().usage.clone()
    else {
        panic!("usage")
    };
    Preview {
        html: String::from_utf8(artifact.bytes.clone()).unwrap(),
        instances,
    }
}

#[test]
fn an_edit_changes_one_react_or_html_instance_and_keeps_its_slot_and_the_saved_view() {
    let consumer = Consumer::new();
    let generation = consumer.generation(consumer.prepare().unwrap());
    for (route, id, slot) in [
        (REACT, "first", "Supplied child"),
        (MIXED, "html-chip", "HTML child"),
    ] {
        let saved = preview(&generation, route, []);
        let key = saved.key(id);
        let edited = preview(
            &generation,
            route,
            [(key.clone(), edit(CHIP, json!({"label":"Edited"}), &[]))],
        );
        assert!(edited.html.contains("Edited"), "{}", edited.html);
        assert!(edited.html.contains(slot), "{}", edited.html);
        assert_eq!(edited.key(id), key, "an edit keeps the instance's key");
        assert_ne!(edited.instances[0].props_key, saved.instances[0].props_key);
        assert_eq!(preview(&generation, route, []).html, saved.html);
        assert_eq!(
            String::from_utf8(generation.render(route).unwrap().bytes.clone()).unwrap(),
            saved.html
        );
    }
}

#[test]
fn an_edit_of_another_component_or_of_an_absent_instance_changes_nothing() {
    let consumer = Consumer::new();
    let generation = consumer.generation(consumer.prepare().unwrap());
    for (route, id) in [(REACT, "first"), (MIXED, "html-chip")] {
        let saved = preview(&generation, route, []);
        for (key, component) in [(saved.key(id), "story"), ("a".repeat(64), CHIP)] {
            let edited = preview(
                &generation,
                route,
                [(key, edit(component, json!({"label":"Edited"}), &[]))],
            );
            assert_eq!(edited.html, saved.html);
        }
    }
}

#[test]
fn edits_reach_nested_instances_and_an_instance_that_another_edit_adds() {
    let consumer = nested_consumer();
    let generation = consumer.generation(consumer.prepare().unwrap());
    let saved = preview(&generation, NESTED, []);
    assert!(saved.html.contains("Two people"));
    let panel = (
        saved.key("team"),
        edit(
            "components/panel",
            json!({"heading":"Edited team"}),
            &["note"],
        ),
    );
    let inner = (
        saved.key("chip"),
        edit(CHIP, json!({"label":"Edited panel chip"}), &[]),
    );
    let card = (
        saved.key("card"),
        edit("components/card", json!({"extra":true}), &[]),
    );
    let base = (
        saved.key("base"),
        edit(CHIP, json!({"label":"Edited card chip"}), &[]),
    );
    let edited = preview(
        &generation,
        NESTED,
        [panel, inner, card.clone(), base.clone()],
    );
    for text in [
        "Edited team",
        "Slot",
        "Edited panel chip",
        "Edited card chip",
        "Extra chip",
    ] {
        assert!(edited.html.contains(text), "{text}: {}", edited.html);
    }
    for text in ["Two people", ">Panel chip", ">Card chip"] {
        assert!(!edited.html.contains(text), "{text}: {}", edited.html);
    }
    let extra = (
        edited.key("extra"),
        edit(CHIP, json!({"label":"Edited extra chip"}), &[]),
    );
    let added = preview(&generation, NESTED, [card, base, extra.clone()]);
    assert!(added.html.contains("Edited extra chip"), "{}", added.html);
    assert!(added.html.contains("Edited card chip"), "{}", added.html);
    assert_eq!(preview(&generation, NESTED, [extra]).html, saved.html);
}
