//! A renderer under a selected dependency root has a logical name in the module graph.
//! Its stylesheet and the precise render keys follow that name.

use std::collections::BTreeSet;

use super::render_key_tests::{consumer, keys, moved};
use super::support::Consumer;

const FOLDER: &str = "packages/ui/node_modules/shared-renderer";
const ROUTE: &str = "styles/node_modules/dot-mokly-roots/1/shared-renderer/renderer.tsx.css";
const STORYBOOK_MAIN: &str =
    include_str!("../../../../tests/fixtures/render-keys/.storybook/main.mjs");

#[test]
fn esbuild_links_package_root_renderer_css_and_keeps_precise_entry_keys() {
    package_root_renderer(r#""compiler":"mokly","roots":[{"dir":"specs"}],"renderer":"RENDERER""#);
}

#[test]
fn vite_links_package_root_renderer_css_and_keeps_precise_entry_keys() {
    package_root_renderer(r#""compiler":"vite","roots":[{"dir":"specs"}],"renderer":"RENDERER""#);
}

#[test]
fn vite_folder_graphs_link_package_root_renderer_css_and_keep_precise_entry_keys() {
    let fixture = package_root_renderer(
        r#""compiler":"vite","parts":[
            {"roots":[{"dir":"specs"}],"renderer":"RENDERER"},
            {"roots":[{"dir":"other"}],"renderer":"RENDERER","storybook":"other/.storybook"}
        ]"#,
    );
    let generation = fixture.generation(fixture.prepare().unwrap());
    assert_eq!(
        generation.plans()["second/index.mobile.html"].stylesheets,
        [format!(
            "../{}",
            ROUTE.replacen("styles/", "styles/other/dot-storybook/", 1)
        )]
    );
}

/// The configuration names the renderer as `RENDERER`. A second part has the entry
/// `second`, and the first part has the other entries.
fn package_root_renderer(settings: &str) -> Consumer {
    let renderer = format!("{FOLDER}/renderer.tsx");
    let fixture = consumer();
    fixture.write(
        "mokly.config.json",
        &format!(
            r#"{{"colorSchemes":["light"],"moduleResolution":{{"packageRoots":["packages/ui"]}},{}}}"#,
            settings.replace("RENDERER", &renderer)
        ),
    );
    fixture.write("packages/ui/package.json", r#"{"name":"fixture-ui"}"#);
    fixture.write("other/.storybook/main.mjs", STORYBOOK_MAIN);
    fixture.write(
        "other/second.stories.tsx",
        "export default { title: 'second', render: () => <p>Second</p> }; export const Primary = {};",
    );
    fixture.write(
        &renderer,
        "import './theme.css'; export default ({node}) => <main data-mode='one'>{node}</main>;",
    );
    fixture.write(&format!("{FOLDER}/theme.css"), ".frame {color: teal}");

    let generation = fixture.generation(fixture.prepare().unwrap());
    for entry in ["s/s", "plain"] {
        let route = format!("{entry}/index.mobile.html");
        let up = "../".repeat(entry.split('/').count());
        assert_eq!(
            generation.plans()[&route].stylesheets.first(),
            Some(&format!("{up}{ROUTE}")),
            "{entry}"
        );
    }
    let css = generation.resource(ROUTE).unwrap().unwrap();
    assert!(str::from_utf8(&css).unwrap().contains("color: teal"));

    let before = keys(&fixture);
    fixture.replace("specs/h.ts", "Hello", "After");
    let after = keys(&fixture);
    assert_eq!(moved(&before, &after), BTreeSet::from(["s/s".into()]));
    fixture.replace(&renderer, "'one'", "'two'");
    let moved = moved(&after, &keys(&fixture));
    assert!(moved.contains("s/s"), "{moved:?}");
    assert!(!moved.contains("label"), "{moved:?}");
    fixture
}
