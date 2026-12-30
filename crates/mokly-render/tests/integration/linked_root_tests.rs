//! A root behind a symbolic link has the documents and the keys of an ordinary root.

use std::collections::{BTreeMap, BTreeSet};

use super::key_fallback_tests::linked_root;
use super::render_key_tests::{consumer, keys, moved};
use super::support::Consumer;

const STORY: &str = "specs/label.stories.tsx";

#[test]
fn an_esbuild_linked_root_has_the_stylesheets_and_the_keys_of_an_ordinary_root() {
    linked_like_ordinary(&[]);
}

#[test]
fn a_vite_linked_root_has_the_stylesheets_and_the_keys_of_an_ordinary_root() {
    linked_like_ordinary(&[(
        "mokly.config.json",
        r#"{"compiler":"vite","colorSchemes":["light"],"roots":[{"dir":"specs"}],"renderer":"renderer.tsx"}"#,
    )]);
}

#[test]
fn a_linked_root_of_a_vite_folder_graph_has_the_stylesheets_and_the_keys_of_an_ordinary_root() {
    linked_like_ordinary(&[
        (
            "mokly.config.json",
            r#"{"compiler":"vite","colorSchemes":["light"],"parts":[
                {"roots":[{"dir":"specs"}],"renderer":"renderer.tsx"},
                {"roots":[{"dir":"other"}],"renderer":"renderer.tsx","storybook":"other/.storybook"}
            ]}"#,
        ),
        (
            "other/.storybook/main.mjs",
            include_str!("../../../../tests/fixtures/render-keys/.storybook/main.mjs"),
        ),
        (
            "other/second.stories.tsx",
            "export default { title: 'second', render: () => <p>Second</p> }; export const Primary = {};",
        ),
    ]);
}

/// The stylesheet links of each view and the CSS that the entry `u` imports.
fn styles(consumer: &Consumer) -> (BTreeMap<String, Vec<String>>, String) {
    let generation = consumer.generation(consumer.prepare().unwrap());
    let plans = generation.plans().iter();
    let links = plans.map(|(view, plan)| (view.clone(), plan.stylesheets.clone()));
    let css = generation.resource("styles/specs/u/u.mockup.tsx.css");
    let css = String::from_utf8(css.unwrap().unwrap()).unwrap();
    (links.collect(), css)
}

fn linked_like_ordinary(files: &[(&str, &str)]) {
    let [ordinary, linked, second] = [consumer(), linked_root(), linked_root()];
    for fixture in [&ordinary, &linked, &second] {
        for (path, contents) in files {
            fixture.write(path, contents);
        }
        fixture.write("specs/label.css", ".label { color: teal }");
        fixture.replace(
            STORY,
            "function Label",
            "import './label.css';\nfunction Label",
        );
    }
    let expected = styles(&ordinary);
    assert_eq!(
        expected.0["label/index.mobile.html"],
        ["../styles/specs/label.stories.tsx.css"]
    );
    assert_eq!(styles(&linked), expected);

    let before = keys(&linked);
    assert_eq!(before, keys(&second));
    linked.replace("specs/u/u.mockup.tsx", ">U</main>", ">Edited</main>");
    let after = keys(&linked);
    assert_eq!(moved(&before, &after), BTreeSet::from(["u/u".into()]));
    linked.replace(STORY, "\"Other\"", "\"Edited\"");
    assert_eq!(
        moved(&after, &keys(&linked)),
        BTreeSet::from(["label".into(), "label/Secondary".into()])
    );
}
