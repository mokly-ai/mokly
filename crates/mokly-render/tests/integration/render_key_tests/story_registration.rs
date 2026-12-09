//! Story meta edits enter the render keys of consumers of the component module.

use std::fs;

use mokly_graph::key::{NodeKind, key};
use mokly_graph::render_inputs::{RenderKeys, with_catalogue_inputs};

use super::{Consumer, consumer};

const STORY: &str = r#"import { Badge, Pill } from "./story-targets.js";
export default { title: "Before", component: Badge };
export const Default = { render: () => <Badge /> };
"#;

fn render_keys(consumer: &Consumer) -> [String; 2] {
    let catalogue = consumer.prepare().unwrap();
    let generation = catalogue.javascript.generation.as_ref().unwrap();
    with_catalogue_inputs(&consumer.config(), &catalogue, generation, |inputs| {
        let keys = RenderKeys::build(inputs, key(NodeKind::RenderInputs, &[b"fallback"]));
        ["specs/story-target.mockup.tsx", "specs/t/t.mockup.tsx"]
            .map(|module| keys.module(module).0.clone())
    })
}

#[test]
fn story_registration_edits_move_related_render_keys_on_both_compilers() {
    for vite in [false, true] {
        let consumer = consumer();
        if vite {
            consumer.replace(
                "mokly.config.json",
                "\"roots\":",
                "\"compiler\": \"vite\",\n  \"roots\":",
            );
            consumer.write(
                "vite.config.ts",
                "import react from '@vitejs/plugin-react'; export default { plugins: [react()] };",
            );
        }
        consumer.write(
            "specs/story-targets.tsx",
            "export function Badge() { return <b>Badge</b>; }\n\
             export function Pill() { return <b>Pill</b>; }",
        );
        consumer.write(
            "specs/story-target.mockup.tsx",
            r#"import { defineScreen } from "@mokly/mokly";
import { Badge } from "./story-targets.js";
export default defineScreen({ title: "Story target", description: "", relatedDocs: [],
  render: () => <Badge /> });
"#,
        );
        let first = "specs/switch.stories.tsx";
        let added = "specs/extra.stories.tsx";
        consumer.write(first, STORY);
        let mut before = render_keys(&consumer);
        for (label, after) in [
            ("same-module retarget", {
                consumer.replace(first, "component: Badge", "component: Pill");
                render_keys(&consumer)
            }),
            ("title change", {
                consumer.replace(first, "Before", "After");
                render_keys(&consumer)
            }),
            ("added stories file", {
                consumer.write(added, &STORY.replace("Before", "Extra"));
                render_keys(&consumer)
            }),
            ("removed stories file", {
                fs::remove_file(consumer.root().join(added)).unwrap();
                render_keys(&consumer)
            }),
        ] {
            assert_ne!(before[0], after[0], "{label} related, Vite = {vite}");
            assert_eq!(before[1], after[1], "{label} unrelated, Vite = {vite}");
            before = after;
        }
    }
}
