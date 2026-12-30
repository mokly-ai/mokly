//! HTML comparisons reuse installed package CSS and warn on different dependency identities.

use std::fs;
use std::path::Path;
use std::process::{Command, Output};

use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::review_affected::ReviewSide;
use mokly_model::{namespace, routes};
use serde_json::{Value, json};
use tempfile::TempDir;

#[expect(dead_code, reason = "this test uses the configured CLI command")]
mod changes_support;
#[path = "html_dependencies/linked_tests.rs"]
mod linked_tests;
#[path = "changes_support/links.rs"]
mod links;
mod publish_support;
#[path = "html_dependencies/scoped_tests.rs"]
mod scoped_tests;
#[path = "html_dependencies/strict_tests.rs"]
mod strict_tests;

use changes_support::{base, run_configured};
use links::link_directory;

/// The plain line of the warning for differing dependency identities.
const WARNING_LINE: &str = "[mokly/warning] configuration \"mokly.config.json\": Base dependencies differ. HTML comparison uses working-tree dependencies.\n";

fn write(root: &Path, path: &str, text: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

/// The commit identity of the fixture repositories. Each test Git command
/// sets it, so no fixture runs `git config` processes for it.
const IDENTITY: [(&str, &str); 4] = [
    ("GIT_AUTHOR_NAME", "Fixture"),
    ("GIT_AUTHOR_EMAIL", "fixture@example.test"),
    ("GIT_COMMITTER_NAME", "Fixture"),
    ("GIT_COMMITTER_EMAIL", "fixture@example.test"),
];

fn git(root: &Path, args: &[&str]) {
    let result = Command::new("git")
        .args(args)
        .envs(IDENTITY)
        .current_dir(root)
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
}

fn fixture() -> TempDir {
    let root = TempDir::new().unwrap();
    git(root.path(), &["init", "-q"]);
    write(root.path(), ".gitignore", ".context/\nnode_modules/\n");
    write(root.path(), ".gitattributes", "package.json text eol=lf\n");
    write(
        root.path(),
        "package.json",
        "{\n  \"dependencies\": {\"theme\": \"1.0.0\"}\n}\n",
    );
    write(
        root.path(),
        "package-lock.json",
        "{\"lockfileVersion\":3,\"packages\":{}}\n",
    );
    write(
        root.path(),
        "mokly.config.json",
        r#"{"stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
    );
    write(root.path(), "style.css", "@import 'theme/theme.css';");
    write(
        root.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<p class=\"theme\">Home</p>",
    );
    write(
        root.path(),
        "node_modules/theme/package.json",
        r#"{"name":"theme","version":"2.0.0"}"#,
    );
    write(
        root.path(),
        "node_modules/theme/theme.css",
        ".theme{color:blue;padding:7px}",
    );
    git(root.path(), &["add", "-A"]);
    git(root.path(), &["commit", "-qm", "base"]);
    git(root.path(), &["branch", "fixture-base"]);
    root
}

fn build(root: &Path, strict: bool) -> Output {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command.args(["build", "--base", "fixture-base", "--out", ".context/site"]);
    if strict {
        command.arg("--strict");
    }
    command
        .current_dir(root)
        .env("MOKLY_OUTPUT", "plain")
        .env("MOKLY_NODE_EXECUTABLE", root.join("missing-node"))
        .output()
        .unwrap()
}

#[test]
fn html_package_upgrade_warns_without_node_and_passes_a_strict_build() {
    let root = fixture();
    let first = build(root.path(), true);
    assert!(
        first.status.success(),
        "{}",
        String::from_utf8_lossy(&first.stderr)
    );
    assert!(!String::from_utf8_lossy(&first.stderr).contains("Base dependencies differ."));
    let site = root.path().join(".context/site");
    write(
        root.path(),
        "package.json",
        "{\"dependencies\":{\"theme\":\"2.0.0\"}}",
    );
    fs::remove_dir_all(&site).unwrap();
    let result = build(root.path(), true);
    let stderr = String::from_utf8_lossy(&result.stderr);
    assert!(result.status.success(), "{stderr}");
    assert_eq!(stderr, WARNING_LINE);
    let index: Value =
        serde_json::from_slice(&fs::read(site.join("mokly-viewer/index.json")).unwrap()).unwrap();
    assert_eq!(index["changesStatus"], "ready");
    assert_eq!(index["screens"][0]["changes"]["included"], false);
    assert!(
        fs::read_to_string(site.join("static/mokly-generated/styles/style.css"))
            .unwrap()
            .contains("7px")
    );
}

#[test]
fn html_dependency_warning_uses_clean_identity_and_detects_lockfile_only_edits() {
    let root = fixture();
    let manifest = fs::read_to_string(root.path().join("package.json")).unwrap();
    write(root.path(), "package.json", &manifest.replace('\n', "\r\n"));
    let equal = build(root.path(), true);
    assert!(
        equal.status.success(),
        "{}",
        String::from_utf8_lossy(&equal.stderr)
    );
    assert!(!String::from_utf8_lossy(&equal.stderr).contains("Base dependencies differ."));
    write(
        root.path(),
        "package-lock.json",
        "{\"lockfileVersion\":3,\"packages\":{\"node_modules/theme\":{\"version\":\"2.0.0\"}}}",
    );
    let changed = build(root.path(), false);
    assert!(
        changed.status.success(),
        "{}",
        String::from_utf8_lossy(&changed.stderr)
    );
    assert!(String::from_utf8_lossy(&changed.stderr).contains("Base dependencies differ."));
}

#[test]
fn html_base_uses_the_working_source_package_layout_without_node() {
    let fixture = base(&[
        (
            "package.json",
            r#"{"name":"catalogue","private":true,"workspaces":["packages/*"]}"#,
        ),
        (
            "mokly.config.json",
            r#"{"review":{"base":"fixture-base"},"stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#,
        ),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<p class=\"theme\">Home</p>",
        ),
        ("style.css", "@import 'theme/skin.css';"),
        (
            "packages/theme/package.json",
            r#"{"name":"theme","exports":{"./skin.css":"./esm/skin.css"}}"#,
        ),
        (
            "packages/theme/source/skin.css",
            ".theme { --workspace-tone: base-source; color: var(--workspace-tone); }",
        ),
    ]);
    let root = fixture.path();
    fs::create_dir(root.join("node_modules")).unwrap();
    link_directory(
        &root.join("packages/theme"),
        &root.join("node_modules/theme"),
    );
    let mut working: Value =
        serde_json::from_slice(&fs::read(root.join("mokly.config.json")).unwrap()).unwrap();
    working["moduleResolution"] = json!({"sourcePackages": {"theme": {"esm": "source"}}});
    write(root, "mokly.config.json", &working.to_string());
    write(
        root,
        "packages/theme/source/skin.css",
        ".theme { --workspace-tone: working-source; color: var(--workspace-tone); }",
    );

    let output = run_configured(
        root,
        &["build", "--out", ".context/site"],
        Some(&root.join("missing-node")),
        &[],
        "plain",
    );
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{stderr}");
    let site = root.join(".context/site");
    let index: CatalogueReadModel =
        serde_json::from_slice(&fs::read(site.join(namespace::viewer("index.json"))).unwrap())
            .unwrap();
    assert_eq!(index.changes_status, ChangesStatus::Ready, "{stderr}");
    let style = routes::comparison_snapshot(
        ReviewSide::Before,
        &format!("{}/styles/style.css", namespace::GENERATED_DIRECTORY),
    );
    let css = fs::read_to_string(site.join(index.comparison_url.0.unwrap()).join(style)).unwrap();
    assert!(css.contains("--workspace-tone: base-source"), "{css}");
}
