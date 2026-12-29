//! Render input keys stay exact for inputs that no closure module names.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::sync::Arc;

use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_model::catalogue::EntryContent;
use serde_json::json;

use super::render_key_tests::{consumer, keys, moved, render_calls};
use super::support::{Consumer, link_directory};

/// An installed package that declares Badge through the unattributed API.
fn kit(consumer: &Consumer) {
    consumer.write(
        "specs/node_modules/kit/package.json",
        r#"{ "name": "kit", "type": "module", "main": "index.js" }"#,
    );
    consumer.write(
        "specs/node_modules/kit/index.js",
        "import { defineComponent } from \"@mokly/mokly\";\n\nexport const badge = defineComponent({\n  element: \"app-badge\",\n  title: \"Badge\",\n  description: \"Badge.\",\n  propSchema: { type: \"object\", additionalProperties: false, properties: {} },\n  props: {},\n  render: () => \"Badge\",\n});\n",
    );
}

#[test]
fn moving_the_re_export_of_an_installed_definition_renders_its_importers_again() {
    let consumer = consumer();
    kit(&consumer);
    consumer.write(
        "specs/kit/badge.mockup.tsx",
        "export { badge } from \"kit\";\n",
    );
    consumer.write(
        "specs/board/board.mockup.tsx",
        "import { defineScreen } from \"@mokly/mokly\";\nimport { badge } from \"kit\";\n\nexport const board = defineScreen({\n  title: \"Board\",\n  description: \"Board.\",\n  props: {},\n  render: () => (\n    <main>\n      <badge.Component />\n    </main>\n  ),\n});\n",
    );
    let first = consumer.generation(consumer.prepare().unwrap());
    first.render("board/board/index.mobile.html").unwrap();
    fs::remove_file(consumer.root().join("specs/kit/badge.mockup.tsx")).unwrap();
    consumer.write(
        "specs/moved/badge.mockup.tsx",
        "export { badge } from \"kit\";\n",
    );
    let calls = render_calls(&consumer).len();
    let second = consumer.generation(consumer.prepare().unwrap());
    second.render("board/board/index.mobile.html").unwrap();
    assert_eq!(
        render_calls(&consumer).split_off(calls),
        [("board/board".to_owned(), "mobile".to_owned())]
    );
}

/// The render keys fixture with its root behind a link. The module graph names the real
/// folder.
pub(super) fn linked_root() -> Consumer {
    let consumer = consumer();
    let root = consumer.root().to_path_buf();
    fs::create_dir(root.join("real")).unwrap();
    fs::rename(root.join("specs"), root.join("real/specs")).unwrap();
    link_directory(&root.join("real/specs"), &root.join("specs"));
    consumer
}

/// Drop the names that the module graph gives the entries of a linked root, so every
/// JavaScript document uses the whole-bundle key.
pub(super) fn unnamed(mut prepared: PreparedCatalogue) -> PreparedCatalogue {
    let generation = prepared.javascript.generation.as_mut().unwrap();
    generation
        .root_modules
        .retain(|path, _| !path.starts_with("specs/"));
    prepared
}

/// The document keys of a linked root without names.
fn whole_keys(consumer: &Consumer) -> BTreeMap<String, String> {
    document_keys(
        consumer
            .generation(unnamed(consumer.prepare().unwrap()))
            .as_ref(),
    )
}

fn document_keys(generation: &dyn RenderGeneration) -> BTreeMap<String, String> {
    generation
        .plans()
        .iter()
        .map(|(route, plan)| (route.clone(), plan.key.0.clone()))
        .collect()
}

#[test]
fn whole_bundle_keys_are_equal_in_two_checkout_folders_and_move_together() {
    let (first, second) = (linked_root(), linked_root());
    let before = whole_keys(&first);
    assert_eq!(before, whole_keys(&second));
    second.replace("specs/u/u.mockup.tsx", ">U</main>", ">Edited</main>");
    let edited = moved(&before, &whole_keys(&second));
    assert!(edited.contains("u/u") && edited.contains("t/t") && edited.contains("label"));
}

#[test]
fn an_edit_to_a_linked_preview_moves_only_the_story_keys() {
    let consumer = consumer();
    let root = consumer.root().to_path_buf();
    fs::rename(root.join(".storybook"), root.join("storybook")).unwrap();
    link_directory(&root.join("storybook"), &root.join(".storybook"));
    consumer.replace(
        ".storybook/preview.tsx",
        "import type",
        "import './theme.css';\nimport type",
    );
    consumer.write("storybook/theme.css", "p { color: teal }");
    let initial = consumer.generation(consumer.prepare().unwrap());
    assert_eq!(
        initial
            .resource("styles/storybook/preview.tsx.css")
            .unwrap(),
        Some(b"p {\n  color: teal;\n}\n".to_vec()),
    );
    let before = keys(&consumer);
    consumer.replace(".storybook/preview.tsx", "\"one\"", "\"two\"");
    let expected: BTreeSet<_> = ["label", "label/Secondary"]
        .into_iter()
        .map(str::to_owned)
        .collect();
    let after = keys(&consumer);
    assert_eq!(moved(&before, &after), expected);
    consumer.write("storybook/theme.css", "p { color: maroon }");
    assert_eq!(moved(&after, &keys(&consumer)), expected);
}

#[test]
fn adding_a_storybook_url_keeps_fallback_keys_for_a_root_with_dir() {
    storybook_link_keys(consumer(), Some("stories"), |prepared| prepared);
}

#[test]
fn adding_a_storybook_url_keeps_whole_bundle_keys() {
    let linked = linked_root();
    let before = whole_keys(&linked);
    linked.replace("specs/u/u.mockup.tsx", ">U</main>", ">Edited</main>");
    // The screen `s/s` does not import `u`, so only the whole-bundle key moves with it.
    assert!(moved(&before, &whole_keys(&linked)).contains("s/s"));
    storybook_link_keys(linked, Some("stories"), unnamed);
}

#[test]
fn storybook_title_edits_keep_fallback_keys_for_a_root_without_dir() {
    storybook_link_keys(consumer(), None, |prepared| prepared);
}

fn storybook_link_keys(
    consumer: Consumer,
    dir: Option<&str>,
    names: fn(PreparedCatalogue) -> PreparedCatalogue,
) {
    fs::create_dir(consumer.root().join("stories")).unwrap();
    fs::rename(
        consumer.root().join("specs/label.stories.tsx"),
        consumer.root().join("stories/label.stories.tsx"),
    )
    .unwrap();
    let renderer = "plugins/node_modules/test-renderer/index.tsx";
    consumer.write("plugins/package.json", "{}");
    consumer.write(renderer, "export default ({node}) => <main>{node}</main>;");
    let main = ".storybook/main.ts";
    consumer.write(
        main,
        "export default { stories: [{ directory: '../stories', titlePrefix: 'Public' }] };",
    );

    let build = |url: Option<&str>| {
        let mut root = json!({});
        if let Some(dir) = dir {
            root["dir"] = json!(dir);
        }
        let mut storybook = json!({"config": ".storybook"});
        if let Some(url) = url {
            storybook["url"] = json!(url);
        }
        consumer.write(
            "mokly.config.json",
            &json!({
                "roots": [{"dir": "specs"}, root],
                "storybook": storybook,
                "colorSchemes": ["light"],
                "renderer": renderer,
                "moduleResolution": {"packageRoots": ["plugins"]},
            })
            .to_string(),
        );
        let mut config = consumer.config();
        consumer
            .runtime
            .expand_storybook_roots(&mut config)
            .unwrap();
        let builder: &dyn CatalogueBuilder = &Builder {
            tree: Arc::new(WorkingTree),
            discovery: Arc::new(Discoverer {
                tree: Arc::new(WorkingTree),
            }),
            definitions: consumer.runtime.clone(),
        };
        let prepared = names(builder.prepare(&config, None).unwrap());
        let bundle = prepared.javascript.generation.as_ref().unwrap();
        assert!(!bundle.modules.contains_key(renderer));
        assert!(
            bundle
                .modules
                .contains_key("node_modules/.mokly-roots/1/test-renderer/index.tsx")
        );
        let factory: &dyn GraphFactory = consumer.runtime.as_ref();
        factory
            .create(&config)
            .unwrap()
            .prepare(config, prepared, None)
            .unwrap()
    };
    let expected = |generation: &dyn RenderGeneration| {
        generation
            .catalogue()
            .model
            .entries
            .iter()
            .filter_map(|entry| match &entry.content {
                EntryContent::Component {
                    story: Some(story), ..
                } => Some((entry.metadata.path.clone(), story.url.clone())),
                _ => None,
            })
            .collect::<BTreeMap<_, _>>()
    };
    let unlinked = build(None);
    assert_eq!(
        expected(unlinked.as_ref()),
        BTreeMap::from([("label".into(), None), ("label/Secondary".into(), None),])
    );
    let url = "https://example.com/";
    let linked = build(Some(url));
    assert_eq!(
        expected(linked.as_ref()),
        BTreeMap::from([
            (
                "label".into(),
                Some("https://example.com/?path=/story/public-label--primary".into())
            ),
            (
                "label/Secondary".into(),
                Some("https://example.com/?path=/story/public-label--secondary".into())
            ),
        ])
    );
    assert!(unlinked.plans().contains_key("s/s/index.mobile.html"));
    assert_eq!(
        (
            linked.generation_key(),
            moved(
                &document_keys(unlinked.as_ref()),
                &document_keys(linked.as_ref())
            )
        ),
        (unlinked.generation_key(), BTreeSet::new()),
        "adding the URL changed render keys",
    );

    consumer.replace(main, "'Public'", "'Updated'");
    let updated = build(Some(url));
    assert_eq!(
        expected(updated.as_ref()),
        BTreeMap::from([
            (
                "label".into(),
                Some("https://example.com/?path=/story/updated-label--primary".into())
            ),
            (
                "label/Secondary".into(),
                Some("https://example.com/?path=/story/updated-label--secondary".into())
            ),
        ])
    );
    assert_eq!(
        (
            updated.generation_key(),
            moved(
                &document_keys(linked.as_ref()),
                &document_keys(updated.as_ref())
            )
        ),
        (linked.generation_key(), BTreeSet::new()),
        "editing the title prefix changed render keys",
    );
}
