//! A PostCSS module that loads a built workspace package through a computed `require`.

use std::fs;
use std::path::Path;
use std::process::Output;

use mokly_model::namespace;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;
use tempfile::TempDir;

#[expect(dead_code, reason = "these tests use the configured CLI command")]
mod changes_support;
#[path = "changes_support/links.rs"]
mod links;
#[path = "changes_support/source_packages.rs"]
#[expect(
    dead_code,
    reason = "these tests give the package its own layout and loads"
)]
mod source_packages;
use changes_support::{run_configured, write};
use source_packages::{built, workspace_fixture};

const CONFIG_PATH: &str = "app/mokly.config.json";
const STYLESHEET_PATH: &str = "app/style.css";
const MANIFEST: &str = "packages/ui/package.json";
const CONFIG: &str = r#"{"repoRoot":"..","roots":[{"dir":"specs"}],"review":{"base":"fixture-base"},"stylesheets":[{"match":"**","stylesheets":["style.css"]}],"postcss":"postcss.mjs"}"#;
const LAYOUT: &str =
    r#"{"compilerOptions":{"outDir":"${configDir}/esm","rootDir":"${configDir}/source"}}"#;

#[test]
fn a_computed_require_loads_a_package_whose_layout_an_installed_configuration_supplies() {
    let root = fixture(r#"{"extends":"@acme/build/tsconfig.json"}"#, "");
    write(
        root.path(),
        "packages/ui/node_modules/@acme/build/tsconfig.json",
        LAYOUT,
    );
    assert_each_side_loads_its_copy(root.path());
}

#[test]
fn a_computed_require_loads_a_package_that_declares_its_layout() {
    let root = fixture(LAYOUT, "");
    assert_each_side_loads_its_copy(root.path());
}

#[test]
fn a_computed_require_accepts_a_working_manifest_that_differs_from_the_base() {
    let root = fixture(LAYOUT, "");
    write(root.path(), MANIFEST, &manifest("2.0.0"));
    assert_each_side_loads_its_copy(root.path());
}

#[test]
fn a_base_source_that_changes_after_its_read_makes_changes_unavailable() {
    let root = fixture(
        LAYOUT,
        r#"
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const theme = join(import.meta.dirname, "theme.txt");
const text = readFileSync(theme, "utf8");
if (!existsSync(join(import.meta.dirname, "working.txt"))) writeFileSync(theme, `${text} changed`);
"#,
    );
    write(root.path(), "app/working.txt", "");
    let output = build(root.path());
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert!(
        stderr.contains("Base file changed during the build: app/theme.txt."),
        "{stderr}"
    );
    let index = index(root.path());
    assert_eq!(index.changes_status, ChangesStatus::Unavailable, "{stderr}");
}

#[test]
fn a_linked_file_that_changes_after_only_the_base_read_it_stops_the_build() {
    let root = fixture(
        LAYOUT,
        r#"
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
if (!existsSync(join(import.meta.dirname, "working.txt"))) {
  const data = createRequire(import.meta.url).resolve("../packages/ui/data.txt");
  writeFileSync(data, `${readFileSync(data, "utf8")} changed`);
}
"#,
    );
    write(root.path(), "app/working.txt", "");
    write(root.path(), "packages/ui/.gitignore", "data.txt\n");
    write(root.path(), "packages/ui/data.txt", "data");
    let output = build(root.path());
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(1), "{stderr}");
    assert!(
        stderr.contains("Inputs changed during the build") && stderr.contains("data.txt"),
        "{stderr}"
    );
}

fn fixture(layout: &str, statements: &str) -> TempDir {
    let module = format!(
        r#"{statements}
const load = name => require(name);
const {{ tone }} = load("@acme/ui/tone");
export default {{ plugins: [{{ postcssPlugin: "tone", Declaration(declaration) {{
  if (declaration.value === "none") declaration.value = tone;
}} }}] }};"#
    );
    let root = built(workspace_fixture(
        CONFIG,
        ".workspace-card { --workspace-tone: none; }",
        &[
            (MANIFEST, &manifest("1.0.0")),
            ("packages/ui/tsconfig.json", layout),
            ("packages/ui/source/tone.js", "exports.tone = 'base-tone';"),
            ("app/postcss.mjs", &module),
            ("app/theme.txt", "theme"),
        ],
    ));
    let path = root.path();
    write(
        path,
        "packages/ui/esm/tone.js",
        "exports.tone = 'build-tone';",
    );
    write(
        path,
        "packages/ui/source/tone.js",
        "exports.tone = 'working-tone';",
    );
    root
}

fn manifest(version: &str) -> String {
    format!(
        r#"{{"name":"@acme/ui","version":"{version}","exports":{{".":"./esm/index.js","./tone":"./esm/tone.js"}}}}"#
    )
}

fn build(root: &Path) -> Output {
    run_configured(
        root,
        &["build", "--config", CONFIG_PATH],
        None,
        &[],
        "plain",
    )
}

fn index(root: &Path) -> CatalogueReadModel {
    let path = root
        .join("mokly-static")
        .join(namespace::viewer("index.json"));
    serde_json::from_slice(&fs::read(path).unwrap()).unwrap()
}

fn assert_each_side_loads_its_copy(root: &Path) {
    let output = build(root);
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let published = root.join("mokly-static");
    let index = index(root);
    assert_eq!(index.changes_status, ChangesStatus::Ready, "{stderr}");
    let style = format!("styles/{STYLESHEET_PATH}");
    let before = routes::comparison_snapshot(
        ReviewSide::Before,
        &format!("{}/{style}", namespace::GENERATED_DIRECTORY),
    );
    let base = published.join(index.comparison_url.0.unwrap()).join(before);
    let css = fs::read_to_string(base).unwrap();
    assert!(css.contains("base-tone"), "{css}");
    let css = fs::read_to_string(published.join(namespace::generated(&style))).unwrap();
    assert!(css.contains("build-tone"), "{css}");
}
