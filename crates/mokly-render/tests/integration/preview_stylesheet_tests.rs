//! Preview-only stylesheet edits are watched and move the owning stories' documents.

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::Arc;

use mokly_model::output::validation::MARKER;

use super::render_key_tests::{consumer, keys, moved};
use super::support::{Consumer, workspace};

const STORYBOOK_MAIN: &str =
    include_str!("../../../../tests/fixtures/render-keys/.storybook/main.mjs");

#[test]
fn a_preview_stylesheet_edit_moves_only_its_stories_and_watches_nested_css() {
    for vite in [false, true] {
        let mut fixture = consumer();
        fixture.runtime = Arc::new((*fixture.runtime).clone().with_stylesheet_watching());
        let compiler = if vite { "\"vite\"" } else { "\"mokly\"" };
        fixture.write(
            "mokly.config.json",
            &format!(
                r#"{{
                    "compiler":{compiler},
                    "parts":[
                        {{"renderer":"renderer.tsx","roots":[{{"dir":"specs"}}]}},
                        {{
                            "renderer":"renderer.tsx",
                            "roots":[{{"dir":"packages/ui/specs"}}],
                            "storybook":"packages/ui/.storybook"
                        }}
                    ]
                }}"#,
            ),
        );
        fixture.write(
            ".storybook/preview.tsx",
            "import './theme.css'; export default {};",
        );
        fixture.write(".storybook/theme.css", "@import './tokens.css';");
        fixture.write(".storybook/tokens.css", ".label {color: teal}");
        if vite {
            fixture.write("packages/ui/.storybook/main.mjs", STORYBOOK_MAIN);
        }
        fixture.write(
            "packages/ui/.storybook/preview.tsx",
            "import './theme.css'; export default {};",
        );
        fixture.write("packages/ui/.storybook/theme.css", ".other {color: blue}");
        fixture.write(
            "packages/ui/specs/other.stories.tsx",
            "export default { render: () => <p>Other preview</p> }; export const Primary = {};",
        );
        let generation = fixture.generation(fixture.prepare().unwrap());
        assert!(
            generation
                .stylesheet_resolution()
                .files
                .contains(".storybook/tokens.css"),
            "Vite={vite}: {:?}",
            generation.stylesheet_resolution().files
        );
        let before = keys(&fixture);
        fixture.write(".storybook/tokens.css", ".label {color: maroon}");
        let after = keys(&fixture);
        assert_eq!(
            moved(&before, &after),
            BTreeSet::from(["label".into(), "label/Secondary".into()]),
            "Vite={vite}",
        );
    }
}

#[test]
fn esbuild_links_package_root_preview_css_and_keeps_precise_story_keys() {
    package_root_preview(false);
}

#[test]
fn vite_links_package_root_preview_css_and_keeps_precise_story_keys() {
    package_root_preview(true);
}

fn package_root_preview(vite: bool) {
    const FOLDER: &str = "packages/ui/node_modules/shared-preview";
    const ROUTE: &str = "styles/node_modules/dot-mokly-roots/1/shared-preview/preview.ts.css";
    let fixture = consumer();
    let compiler = if vite { "\"vite\"" } else { "\"mokly\"" };
    fixture.write(
        "mokly.config.json",
        &format!(
            r#"{{
                    "compiler":{compiler},
                "moduleResolution":{{"packageRoots":["packages/ui"]}},
                "roots":[{{"dir":"specs"}}],
                "storybook":"{FOLDER}"
            }}"#,
        ),
    );
    fixture.write("packages/ui/package.json", r#"{"name":"fixture-ui"}"#);
    if vite {
        fixture.write(&format!("{FOLDER}/main.mjs"), STORYBOOK_MAIN);
    }
    let preview = format!("{FOLDER}/preview.ts");
    fixture.write(
        &preview,
        "import './theme.css'; export default { initialGlobals: { mode: 'one' } };",
    );
    fixture.write(&format!("{FOLDER}/theme.css"), ".label {color: teal}");

    let generation = fixture.generation(fixture.prepare().unwrap());
    let story = generation.render("label/index.mobile.html").unwrap();
    let html = str::from_utf8(&story.bytes).unwrap();
    assert!(html.contains(&format!("href=\"../{ROUTE}\"")), "{html}");
    let css = generation.resource(ROUTE).unwrap().unwrap();
    assert!(str::from_utf8(&css).unwrap().contains("color: teal"));

    let before = keys(&fixture);
    fixture.replace("specs/h.ts", "Hello", "After");
    let after = keys(&fixture);
    assert_eq!(moved(&before, &after), BTreeSet::from(["s/s".into()]));
    fixture.replace(&preview, "'one'", "'two'");
    assert_eq!(
        moved(&after, &keys(&fixture)),
        BTreeSet::from(["label".into(), "label/Secondary".into()]),
    );
}

/// Both parts have the default Storybook folder of the repository root. The
/// renderer of the second part imports `both.css`, imports no stylesheet, or is
/// absent. The preview leaves out only the files that the renderers of both parts
/// hold, so the stories of the second part get each other file from the preview.
#[test]
fn a_preview_keeps_a_file_that_only_the_renderer_of_another_part_of_its_folder_imports() {
    let preview = "styles/dot-storybook/preview.tsx.css";
    let renderer = "../styles/second/renderer.tsx.css";
    for (second, kept, links) in [
        (
            Some("import '../shared/both.css';"),
            vec![".only-first"],
            vec![renderer.to_owned(), format!("../{preview}")],
        ),
        (
            Some(""),
            vec![".only-first", ".both"],
            vec![format!("../{preview}")],
        ),
        (
            None,
            vec![".only-first", ".both"],
            vec![format!("../{preview}")],
        ),
    ] {
        let fixture = Consumer::new();
        let setting = second.map_or("", |_| r#","renderer":"second/renderer.tsx""#);
        fixture.write(
            "mokly.config.json",
            &format!(
                r#"{{"colorSchemes":["light"],"parts":[
                    {{"roots":[{{"dir":"first"}}],"renderer":"first/renderer.tsx"}},
                    {{"roots":[{{"dir":"second"}}]{setting}}}
                ]}}"#
            ),
        );
        fixture.write(
            "first/renderer.tsx",
            "import '../shared/only-first.css'; import '../shared/both.css'; \
             export default ({node}) => <main>{node}</main>;",
        );
        if let Some(imports) = second {
            fixture.write(
                "second/renderer.tsx",
                &format!("{imports} export default ({{node}}) => <main>{{node}}</main>;"),
            );
        }
        fixture.write("shared/only-first.css", ".only-first {color: teal}");
        fixture.write("shared/both.css", ".both {color: navy}");
        fixture.write(
            ".storybook/preview.tsx",
            "import '../shared/only-first.css'; import '../shared/both.css'; export default {};",
        );
        for (part, name) in [("first", "home"), ("second", "label")] {
            fixture.write(
                &format!("{part}/{name}.stories.tsx"),
                "export default { render: () => <p>Story</p> }; export const Primary = {};",
            );
        }
        let generation = fixture.generation(fixture.prepare().unwrap());
        let css = generation.resource(preview).unwrap().unwrap();
        let css = str::from_utf8(&css).unwrap();
        let present: Vec<_> = [".only-first", ".both"]
            .into_iter()
            .filter(|class| css.contains(class))
            .collect();
        assert_eq!(present, kept, "{second:?}: {css}");
        assert_eq!(
            generation.plans()["label/index.mobile.html"].stylesheets,
            links,
            "{second:?}"
        );
    }
}

#[test]
fn a_build_with_preview_css_and_a_javascript_image_writes_only_public_paths() {
    let fixture = Consumer::single();
    fixture.write(
        "mokly.config.json",
        r#"{"roots":[{"dir":"specs","files":["**/*.stories.tsx"]}]}"#,
    );
    fixture.write(
        ".storybook/preview.tsx",
        r#"
import './theme.css';
import icon from './icon.svg';
export const decorators = [(Story) => <div><img src={icon} alt="Icon" /><Story /></div>];
"#,
    );
    fixture.write(".storybook/theme.css", "p {color: teal}");
    let image = r#"<svg xmlns="http://www.w3.org/2000/svg"></svg>"#;
    fixture.write(".storybook/icon.svg", image);
    // The build gets its own OS cache home. With the host home, its first
    // cache write can create `~/.cache` in an ancestor of the durable plan
    // fixtures while another test captures.
    let cache = tempfile::tempdir().unwrap();
    let home = dunce::canonicalize(cache.path()).unwrap();
    let result = Command::new("node")
        .arg(workspace().join("packages/mokly/bin/mokly.mjs"))
        .args(["build", "--no-changes", "--strict", "--out=.context/site"])
        .current_dir(fixture.root())
        .env("MOKLY_OUTPUT", "plain")
        .env("HOME", &home)
        .env("XDG_CACHE_HOME", home.join(".cache"))
        .env("LOCALAPPDATA", home.join("AppData").join("Local"))
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    let output = fixture.root().join(".context/site");
    let generated = output.join("static/mokly-generated");
    assert_eq!(
        fs::read_to_string(generated.join("styles/dot-storybook/preview.tsx.css")).unwrap(),
        "p {\n  color: teal;\n}\n",
    );
    assert_eq!(
        fs::read_to_string(generated.join("assets/dot-storybook/icon.svg")).unwrap(),
        image,
    );
    let document = fs::read_to_string(generated.join("story/index.mobile.html")).unwrap();
    assert!(document.contains("src=\"../assets/dot-storybook/icon.svg\""));
    assert!(output.join(MARKER).is_file());
    assert_public_paths(&output, &output);
}

fn assert_public_paths(output: &Path, directory: &Path) {
    for entry in fs::read_dir(directory).unwrap() {
        let entry = entry.unwrap();
        let path = entry.path();
        if path != output.join(MARKER) {
            assert!(
                !entry.file_name().to_string_lossy().starts_with('.'),
                "{}",
                path.display()
            );
        }
        if entry.file_type().unwrap().is_dir() {
            assert_public_paths(output, &path);
        }
    }
}
