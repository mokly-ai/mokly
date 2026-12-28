//! The renderer of each part wraps the renders of its part, moves only the keys of
//! the views that it wraps, and gives its stylesheet to the documents of its part. A
//! renderer that a configuration names through `..` still moves the keys it renders.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_graph::types::GraphFactory;
use mokly_sidecar::methods::Call;

use super::render_key_tests::{consumer, keys, moved};
use super::support::Consumer;

/// Two parts, each with its own renderer, which marks its wrapper with its part.
const PARTS: &str = r#"{"colorSchemes":["light"],"parts":[{"dir":"first","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"},{"dir":"second","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"}]}"#;

/// A component of the second part that the HTML screen of the first part uses.
const BADGE: &str = "import {defineComponent} from '@mokly/mokly'; export default defineComponent({element:'app-badge',title:'Badge',description:'',propSchema:{type:'object',additionalProperties:false,properties:{}},props:{},render:()=> <b>Badge</b>});";

/// A React screen whose render is one paragraph with its title.
fn screen(title: &str) -> String {
    format!(
        "import {{defineScreen}} from '@mokly/mokly'; export default defineScreen({{title:'{title}',description:'',props:{{}},render:()=> <p>{title}</p>}});"
    )
}

/// Two parts with a screen each, a component of the second part, and an HTML screen of
/// the first part that uses it. Each renderer marks its wrapper with its part and,
/// with `css`, imports a stylesheet of its own.
fn two_parts(css: bool) -> Consumer {
    let consumer = Consumer::new();
    consumer.write("mokly.config.json", PARTS);
    for part in ["first", "second"] {
        let import = if css {
            format!("import './{part}.css'; ")
        } else {
            String::new()
        };
        consumer.write(
            &format!("{part}/renderer.tsx"),
            &format!(
                "{import}export default ({{node}}) => <main data-part=\"{part}\">{{node}}</main>;"
            ),
        );
        consumer.write(
            &format!("{part}/{part}.css"),
            &format!(".{part} {{ color: teal; }}"),
        );
    }
    consumer.write("first/specs/home.mockup.tsx", &screen("Home"));
    consumer.write("second/specs/away.mockup.tsx", &screen("Away"));
    consumer.write("second/specs/badge.mockup.tsx", BADGE);
    consumer.write(
        "first/specs/board.screen.html",
        "---\ntitle: Board\n---\n\n<app-badge></app-badge>\n",
    );
    consumer
}

#[test]
fn each_part_wraps_its_screens_and_components_with_its_own_renderer() {
    let consumer = two_parts(false);
    let generation = consumer.generation(consumer.prepare().unwrap());
    for (path, own, other) in [
        ("home", "first", "second"),
        ("away", "second", "first"),
        ("board", "second", "first"),
    ] {
        let rendered = generation
            .render(&format!("{path}/index.mobile.html"))
            .unwrap();
        let html = String::from_utf8_lossy(&rendered.bytes);
        assert!(
            html.contains(&format!("<main data-part=\"{own}\">")),
            "{path}: {html}"
        );
        assert!(
            !html.contains(&format!("data-part=\"{other}\"")),
            "{path}: {html}"
        );
    }
}

#[test]
fn an_edit_of_one_part_renderer_moves_only_the_keys_of_the_views_that_it_wraps() {
    let consumer = two_parts(false);
    let before = keys(&consumer);
    consumer.replace(
        "second/renderer.tsx",
        "data-part=\"second\"",
        "data-part=\"second\" data-edited=\"yes\"",
    );
    let after = keys(&consumer);
    // The board of the first part renders the badge of the second part.
    assert_eq!(
        moved(&before, &after),
        BTreeSet::from(["away".into(), "badge".into(), "board".into()])
    );
}

#[test]
fn a_document_links_its_own_part_renderer_stylesheet_first() {
    let consumer = two_parts(true);
    consumer.write(
        "second/specs/plain.screen.html",
        "---\ntitle: Plain\n---\n\n<p>Plain</p>\n",
    );
    let generation = consumer.generation(consumer.prepare().unwrap());
    let first = "../styles/first/renderer.tsx.css";
    let second = "../styles/second/renderer.tsx.css";
    for (path, expected) in [
        ("home", vec![first]),
        ("away", vec![second]),
        ("badge", vec![second]),
        // The only React content of this HTML screen of the first part is a component
        // of the second part.
        ("board", vec![first, second]),
        // This HTML screen of the second part has no React content.
        ("plain", vec![second]),
    ] {
        let plan = &generation.plans()[&format!("{path}/index.mobile.html")];
        assert_eq!(plan.stylesheets, expected, "{path}");
    }
}

/// Every document key of the configuration in `app/`, which names `../renderer.tsx`.
fn nested_keys(consumer: &Consumer) -> BTreeMap<String, String> {
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader
        .load(consumer.root(), Some(Path::new("app/mokly.config.json")))
        .unwrap();
    let builder: &dyn CatalogueBuilder = &Builder {
        tree: Arc::new(WorkingTree),
        discovery: Arc::new(Discoverer {
            tree: Arc::new(WorkingTree),
        }),
        definitions: consumer.runtime.clone(),
    };
    let prepared = builder.prepare(&config, None).unwrap();
    let factory: &dyn GraphFactory = consumer.runtime.as_ref();
    let generation = factory
        .create(&config)
        .unwrap()
        .prepare(config, prepared, None)
        .unwrap();
    generation
        .plans()
        .iter()
        .map(|(route, plan)| (route.clone(), plan.key.0.clone()))
        .collect()
}

#[test]
fn a_renderer_named_through_a_parent_segment_moves_every_screen_key_when_it_changes() {
    let consumer = consumer();
    consumer.write(
        "app/mokly.config.json",
        r#"{"repoRoot":"..","roots":[{"dir":"../specs"}],"colorSchemes":["light"],"renderer":"../renderer.tsx"}"#,
    );
    let before = nested_keys(&consumer);
    consumer.replace("theme.ts", "\"plain\"", "\"dark\"");
    let after = nested_keys(&consumer);
    let moved: BTreeSet<_> = before
        .iter()
        .filter(|(route, key)| after.get(*route) != Some(*key))
        .map(|(route, _)| route.rsplit_once("/index.").unwrap().0)
        .collect();
    assert_eq!(
        moved,
        BTreeSet::from(["c", "c/filled", "html", "p", "s/s", "t/t", "u/u"])
    );
}

#[test]
fn a_renderer_named_through_a_parent_segment_keeps_per_entry_keys() {
    let consumer = consumer();
    consumer.write(
        "app/mokly.config.json",
        r#"{"repoRoot":"..","roots":[{"dir":"../specs"}],"colorSchemes":["light"],"renderer":"../renderer.tsx"}"#,
    );
    let before = nested_keys(&consumer);
    let module = std::fs::read_to_string(consumer.root().join("specs/h.ts")).unwrap();
    consumer.write("specs/h.ts", &format!("{module}// edit\n"));
    let after = nested_keys(&consumer);
    let moved: BTreeSet<_> = before
        .iter()
        .filter(|(route, key)| after.get(*route) != Some(*key))
        .map(|(route, _)| route.rsplit_once("/index.").unwrap().0)
        .collect();
    assert_eq!(moved, BTreeSet::from(["s/s"]));
    let renderers: BTreeSet<_> = consumer
        .pool
        .calls
        .lock()
        .unwrap()
        .iter()
        .filter_map(|call| match call {
            Call::Bundle(request) => Some(
                request
                    .params
                    .parts
                    .iter()
                    .map(|part| part.renderer.clone())
                    .collect::<Vec<_>>(),
            ),
            _ => None,
        })
        .collect();
    assert_eq!(
        renderers,
        BTreeSet::from([vec![Some("renderer.tsx".to_owned())]])
    );
}
