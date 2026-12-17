//! Generated schema links follow each manager's default workspace installation.

use std::fs;

use serde_json::json;

use super::fixture::{Fixture, MANIFEST, stderr, success};

const CONFIG: &str = "apps/web/setup/mokly.config.json";
const SCHEMA: &str = "node_modules/@mokly/mokly/config.schema.json";
const SCHEMA_BYTES: &[u8] = b"{\"title\":\"Packaged Mokly schema\"}\n";
const WORKSPACE: &str = r#"{"private":true,"workspaces":["apps/*"]}"#;

#[test]
fn init_links_the_npm_workspace_schema_at_the_root_installation() {
    let fixture = workspace(WORKSPACE, Some(("package-lock.json", b"")), ".");
    assert_schema(
        &fixture,
        "../../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_links_the_yarn_workspace_schema_at_the_root_installation() {
    let fixture = workspace(
        r#"{"private":true,"workspaces":{"packages":["apps/*"]}}"#,
        Some(("yarn.lock", b"")),
        ".",
    );
    assert_schema(
        &fixture,
        "../../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_keeps_the_isolated_bun_workspace_schema_at_the_package() {
    let fixture = workspace(
        WORKSPACE,
        Some((
            "bun.lock",
            b"{\n  \"lockfileVersion\": 1,\n  \"configVersion\": 1,\n  \"workspaces\": {},\n}\n",
        )),
        "apps/web",
    );
    assert_schema(&fixture, "../node_modules/@mokly/mokly/config.schema.json");
}

#[test]
fn init_links_the_legacy_bun_workspace_schema_at_the_root_installation() {
    let fixture = workspace(
        WORKSPACE,
        Some((
            "bun.lock",
            b"{\n  \"lockfileVersion\": 1,\n  \"configVersion\": 0,\n  \"workspaces\": {},\n}\n",
        )),
        ".",
    );
    assert_schema(
        &fixture,
        "../../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_links_the_binary_bun_workspace_schema_at_the_root_installation() {
    let fixture = workspace(WORKSPACE, Some(("bun.lockb", b"legacy binary lock")), ".");
    assert_schema(
        &fixture,
        "../../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_finds_the_workspace_schema_without_a_lockfile() {
    let fixture = workspace(WORKSPACE, None, ".");
    assert_schema(
        &fixture,
        "../../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_uses_the_nearest_workspace_manifest_without_a_lockfile() {
    let fixture = workspace(WORKSPACE, None, "apps");
    fixture.write(
        "apps/package.json",
        r#"{"private":true,"workspaces":["web"]}"#,
    );
    assert_schema(
        &fixture,
        "../../node_modules/@mokly/mokly/config.schema.json",
    );
}

#[test]
fn init_keeps_a_nonmember_schema_at_the_package() {
    let fixture = workspace(
        r#"{"private":true,"workspaces":["packages/*"]}"#,
        Some(("package-lock.json", b"")),
        "apps/web",
    );
    assert_schema(&fixture, "../node_modules/@mokly/mokly/config.schema.json");
}

#[test]
fn init_keeps_an_excluded_workspace_schema_at_the_package() {
    let fixture = workspace(
        r#"{"private":true,"workspaces":["apps/*","!apps/web"]}"#,
        Some(("package-lock.json", b"")),
        "apps/web",
    );
    assert_schema(&fixture, "../node_modules/@mokly/mokly/config.schema.json");
}

#[test]
fn init_uses_the_workspace_of_the_nearest_detected_lockfile_for_the_schema() {
    let fixture = workspace(WORKSPACE, Some(("package-lock.json", b"")), "apps");
    fixture.write(
        "apps/package.json",
        r#"{"private":true,"workspaces":["web"]}"#,
    );
    fixture.write("apps/yarn.lock", b"");
    assert_schema(
        &fixture,
        "../../node_modules/@mokly/mokly/config.schema.json",
    );
}

fn workspace(manifest: &str, lock: Option<(&str, &[u8])>, install: &str) -> Fixture {
    let fixture = Fixture::new();
    fixture.git();
    fixture.write(MANIFEST, manifest);
    fixture.write("apps/web/package.json", b"{\"name\":\"web\"}\n");
    if let Some((name, bytes)) = lock {
        fixture.write(name, bytes);
    }
    fixture.write(&format!("{install}/{SCHEMA}"), SCHEMA_BYTES);
    fixture
}

fn assert_schema(fixture: &Fixture, expected: &str) {
    let manifest = fixture.read(MANIFEST);
    let result = fixture.init(".", "plain", &["--config", CONFIG, "--no-agent-files"]);
    success(&result);
    assert_eq!(stderr(&result), "");
    let config = fixture.json(CONFIG);
    assert_eq!(config, json!({"$schema":expected,"repoRoot":"../../.."}));
    let target = fixture.root.join("apps/web/setup").join(expected);
    assert_eq!(fs::read(target).unwrap(), SCHEMA_BYTES);
    assert_eq!(fixture.read(MANIFEST), manifest);
    let bytes = fixture.read(CONFIG);
    let rerun = fixture.init(".", "plain", &["--config", CONFIG, "--no-agent-files"]);
    assert!(success(&rerun).starts_with(&format!("Kept {CONFIG}\n")));
    assert_eq!(stderr(&rerun), "");
    assert_eq!(fixture.read(CONFIG), bytes);
}
