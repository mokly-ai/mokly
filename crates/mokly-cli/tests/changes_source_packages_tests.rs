//! The native CLI compares workspace packages with custom build and source layouts.

use std::fs;
use std::path::Path;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::review_affected::ReviewSide;
use mokly_model::{namespace, routes};
use serde_json::{Value, json};
use tempfile::TempDir;

mod changes_support;
#[path = "changes_support/links.rs"]
mod links;
#[path = "changes_support/source_packages.rs"]
mod source_packages;
use changes_support::{run, run_configured, write};
use links::link_directory;
use source_packages::{built, shared_layout, workspace_fixture};

const CONFIG_PATH: &str = "app/mokly.config.json";
const STYLESHEET_PATH: &str = "app/style.css";

#[test]
fn changes_use_source_when_both_configurations_have_the_same_override() {
    let root = workspace(Some("source"));
    assert_changes_use_source(root.path());
}

#[test]
fn changes_use_source_when_tailwind_inlines_the_workspace_stylesheet() {
    let config = config(Some("source")).replacen('{', r#"{"postcss":"postcss.mjs","#, 1);
    let plugin = [(
        "app/postcss.mjs",
        "import tailwind from '@tailwindcss/postcss'; export default { plugins: [tailwind({ base: import.meta.dirname, optimize: false })] };",
    )];
    let css = "@import '@acme/ui/skin.css' layer(components);";
    assert_changes_use_source(built(workspace_fixture(&config, css, &plugin)).path());
}

#[test]
fn identical_source_overrides_share_stylesheets_and_pass_renders() {
    let root = workspace_fixture(&config(Some("source")), "@import '@acme/ui/skin.css';", &[]);
    let output = run(
        root.path(),
        &["build", "--config", CONFIG_PATH, "--debug-timings"],
    );
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let index = read_index(&root.path().join("mokly-static"));
    assert_eq!(index.changes_status, ChangesStatus::Ready, "{stderr}");

    let timings: Vec<Value> = stderr
        .lines()
        .filter_map(|line| line.strip_prefix("[mokly:timing] "))
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    let starts = |stage: &str| {
        timings
            .iter()
            .filter(|record| record["stage"] == stage && record["event"] == "start")
            .count()
    };
    let compared = timings
        .iter()
        .find(|record| record["stage"] == "review.compare-views" && record["event"] == "counts")
        .expect("the pass reports its compared views");
    let cache = timings
        .iter()
        .find(|record| record["stage"] == "render.cache" && record["parentId"] == compared["id"])
        .expect("the pass reports render cache counts");
    assert_eq!(starts("css.bundle"), 1, "only the head compiles CSS");
    assert_eq!(starts("render.fragment"), 2, "each view renders JS once");
    assert_eq!(compared["views"], json!(2));
    assert_eq!(compared["admittedViews"], json!(2));
    assert!(cache["hits"].as_u64().unwrap() >= 2, "{cache}");
    assert_eq!(starts("review.capture-side"), 0);
}

#[test]
fn changes_use_the_working_override_when_the_base_has_no_entry() {
    let root = workspace(None);
    write(root.path(), CONFIG_PATH, &config(Some("source")));
    assert_changes_use_source(root.path());
}

#[test]
fn changes_use_each_sides_override_after_a_source_folder_rename() {
    let root = workspace(Some("source"));
    let package = root.path().join("packages/ui");
    fs::rename(package.join("source"), package.join("src2")).unwrap();
    write(root.path(), CONFIG_PATH, &config(Some("src2")));
    assert_changes_use_source(root.path());
}

#[test]
fn changes_fall_back_to_the_working_override_when_the_base_entry_misses() {
    let root = workspace(Some("wrong"));
    write(root.path(), CONFIG_PATH, &config(Some("source")));
    assert_changes_use_source(root.path());
}

#[test]
fn changes_use_the_layout_folders_that_installed_configurations_supply() {
    let root = shared_layout(
        &config(None),
        r#"["@acme/build/tsconfig.json","../../app/node_modules/@acme/source/tsconfig.json"]"#,
        &[],
    );
    for (file, options) in [
        (
            "packages/ui/node_modules/@acme/build",
            r#""outDir":"${configDir}/esm""#,
        ),
        (
            "app/node_modules/@acme/source",
            r#""rootDir":"${configDir}/source""#,
        ),
    ] {
        write(
            root.path(),
            &format!("{file}/tsconfig.json"),
            &format!(r#"{{"compilerOptions":{{{options}}}}}"#),
        );
    }
    assert_changes_use_source(root.path());
}

#[test]
fn changes_read_each_sides_copy_of_a_linked_layout_configuration() {
    let layout = |source: &str| {
        format!(
            r#"{{"compilerOptions":{{"outDir":"${{configDir}}/esm","rootDir":"${{configDir}}/{source}"}}}}"#
        )
    };
    let root = shared_layout(
        &config(None),
        r#""@acme/layout/library.json""#,
        &[("packages/layout/library.json", &layout("source"))],
    );
    let path = root.path();
    let package = path.join("packages/ui");
    fs::create_dir_all(package.join("node_modules/@acme")).unwrap();
    link_directory(
        &path.join("packages/layout"),
        &package.join("node_modules/@acme/layout"),
    );
    fs::rename(package.join("source"), package.join("src2")).unwrap();
    fs::remove_file(path.join("packages/layout/library.json")).unwrap();
    write(path, "packages/layout/ui.json", &layout("src2"));
    write(
        path,
        "packages/ui/tsconfig.json",
        r#"{"extends":"@acme/layout/ui.json"}"#,
    );
    assert_changes_use_source(path);
}

#[test]
fn changes_keep_a_tracked_base_stylesheet_when_the_working_build_is_absent() {
    let working_config = config(Some("source"));
    let mut base_config: Value = serde_json::from_str(&working_config).unwrap();
    base_config["moduleResolution"]["sourcePackages"]["@acme/ui"] = json!(false);
    let built = "packages/ui/esm/skin.css";
    let root = workspace_fixture(
        &base_config.to_string(),
        "@import '@acme/ui/skin.css';",
        &[
            (".gitignore", "node_modules/\nmokly-static/\n"),
            (
                "packages/ui/package.json",
                r#"{"name":"@acme/ui","exports":{".":"./source/index.ts","./skin.css":"./esm/skin.css"}}"#,
            ),
            (
                built,
                ".workspace-card { --workspace-tone: base-build; color: var(--workspace-tone); }",
            ),
        ],
    );
    let root = root.path();
    fs::remove_file(root.join(built)).unwrap();
    write(root, CONFIG_PATH, &working_config);

    let output = run(root, &["build", "--config", CONFIG_PATH]);
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let published = root.join("mokly-static");
    let index = read_index(&published);
    assert_eq!(index.changes_status, ChangesStatus::Ready, "{stderr}");
    let style = routes::comparison_snapshot(
        ReviewSide::Before,
        &format!(
            "{}/styles/{STYLESHEET_PATH}",
            namespace::GENERATED_DIRECTORY
        ),
    );
    let css =
        fs::read_to_string(published.join(index.comparison_url.0.unwrap()).join(style)).unwrap();
    assert!(css.contains("base-build"), "{css}");
}

#[test]
fn changes_explain_the_missing_override_when_only_the_head_can_load_the_build() {
    let root = built(workspace_fixture(
        &config(None),
        ".workspace-card { color: blue; }",
        &[],
    ));
    let output = run_configured(
        root.path(),
        &["build", "--config", CONFIG_PATH],
        None,
        &[],
        "plain",
    );
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let index = read_index(&root.path().join("mokly-static"));
    assert_eq!(index.changes_status, ChangesStatus::Unavailable, "{stderr}");
    assert_eq!(index.comparison_url.0, None);

    let base_diagnostic = stderr
        .lines()
        .skip_while(|line| !line.starts_with("base "))
        .collect::<Vec<_>>()
        .join("\n");
    assert!(
        base_diagnostic.contains("module packages/ui/esm/index.js has no source in this side; set moduleResolution.sourcePackages for @acme/ui"),
        "{stderr}"
    );
    let warning = concat!(
        "[mokly/warning] configuration \"app/mokly.config.json\": ",
        "module packages/ui/esm/index.js is ignored by Git, so a later base cannot load it; ",
        "set moduleResolution.sourcePackages for @acme/ui",
    );
    assert!(stderr.lines().any(|line| line == warning), "{stderr}");
}

fn workspace(base_source: Option<&str>) -> TempDir {
    built(workspace_fixture(
        &config(base_source),
        "@import '@acme/ui/skin.css';",
        &[],
    ))
}

fn config(source: Option<&str>) -> String {
    let mut config = json!({
        "repoRoot": "..",
        "roots": [{"dir": "specs"}],
        "review": {"base": "fixture-base"},
        "stylesheets": [{"match": "**", "stylesheets": ["style.css"]}]
    });
    if let Some(source) = source {
        config["moduleResolution"] = json!({"sourcePackages": {"@acme/ui": {"esm": source}}});
    }
    config.to_string()
}

fn assert_changes_use_source(root: &Path) {
    let output = run(root, &["build", "--config", CONFIG_PATH]);
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    let stdout = String::from_utf8(output.stdout).unwrap();
    assert!(
        stdout.contains("Changes ready · 1 change"),
        "{stdout}\n{stderr}"
    );
    assert!(stderr.is_empty(), "{stderr}");

    let published = root.join("mokly-static");
    let index = read_index(&published);
    assert_eq!(index.changes_status, ChangesStatus::Ready);
    let comparison = published.join(index.comparison_url.0.unwrap());
    let card = routes::view("card", Viewport::Desktop, ColorScheme::Light);
    let before = routes::comparison_snapshot(ReviewSide::Before, namespace::GENERATED_DIRECTORY);
    for (generated, markup, tone) in [
        (comparison.join(before), ">Base source</p>", "base-source"),
        (
            published.join(namespace::generated("")),
            ">Working source</p>",
            "working-source",
        ),
    ] {
        let card = generated.join(&card);
        let html = fs::read_to_string(&card).unwrap();
        assert!(html.contains(markup), "{}: {html}", card.display());

        let style = generated.join(format!("styles/{STYLESHEET_PATH}"));
        let css = fs::read_to_string(&style).unwrap();
        assert!(css.contains(tone), "{}: {css}", style.display());
    }
}

fn read_index(published: &Path) -> CatalogueReadModel {
    serde_json::from_slice(&fs::read(published.join(namespace::viewer("index.json"))).unwrap())
        .unwrap()
}
