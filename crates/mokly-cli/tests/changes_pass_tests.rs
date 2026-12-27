//! A Changes build validates and writes views in a private comparison pass.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use mokly_model::output::validation::MARKER;
use mokly_model::review_affected::ReviewSide;
use mokly_model::{namespace, routes};
use serde_json::Value;

#[expect(
    dead_code,
    reason = "the pass assertions use the configured timing command"
)]
mod changes_support;
#[path = "changes_support/links.rs"]
mod links;
use changes_support::{base, run_configured, write};
use links::link_directory;

const PAGE: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>Before</p></body></html>";
const HEAD: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>Current</p></body></html>";
const BAD_A: &str = "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><img src=\"../../missing-a.svg\"></body></html>";
const BAD_Z: &str = "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><img src=\"../../missing-z.svg\"></body></html>";
const IMAGE: &str = "---\nelement: ui-image\ntitle: Image\npropSchema:\n  type: object\n  additionalProperties: false\n  required: [image]\n  properties:\n    image: { type: string }\nprops: { image: 'https://example.test/example.svg' }\n---\n<img src=\"{{image}}\">";
const DYNAMIC_IMAGE_PAGE: &str = "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><ui-image image=\"../../missing-z.svg\"></ui-image></body></html>";
/// The base markup of a screen that changes, so that a row compares and the
/// comparison generation keeps its files.
const COMPARED_BEFORE: &str = "---\ntitle: Compared\n---\n<p>Old screen</p>";
/// The current markup of the compared screen.
const COMPARED_AFTER: &str = "---\ntitle: Compared\n---\n<p>New screen</p>";

fn build(root: &Path, extra: &[&str], environment: &[(&str, &str)]) -> Output {
    let mut args = vec![
        "build",
        "--base",
        "fixture-base",
        "--out",
        ".context/site",
        "--sidecars",
        "1",
        "--debug-timings",
    ];
    args.extend_from_slice(extra);
    run_configured(root, &args, None, environment, "plain")
}

fn records(output: &Output) -> Vec<Value> {
    String::from_utf8_lossy(&output.stderr)
        .lines()
        .filter_map(|line| line.strip_prefix("[mokly:timing] "))
        .map(|line| serde_json::from_str(line).unwrap())
        .collect()
}

fn pass(trace: &[Value], status: &str) -> usize {
    let captures = trace
        .iter()
        .filter(|record| record["stage"] == "review.capture-side" && record["event"] == "start")
        .count();
    assert_eq!(captures, 0, "Changes must run without review.capture-side");
    let base = trace
        .iter()
        .position(|record| record["stage"] == "review.base-tree" && record["event"] == "end")
        .unwrap();
    let started = trace
        .iter()
        .position(|record| record["stage"] == "review.compare-views" && record["event"] == "start")
        .unwrap();
    assert!(base < started);
    assert_eq!(trace[base]["status"], "ok");
    let finished = trace
        .iter()
        .position(|record| record["id"] == trace[started]["id"] && record["event"] == "end")
        .unwrap();
    assert_eq!(trace[finished]["status"], status);
    finished
}

fn site(root: &Path) -> PathBuf {
    root.join(".context/site")
}

fn index(root: &Path) -> Value {
    serde_json::from_slice(&fs::read(site(root).join(namespace::viewer("index.json"))).unwrap())
        .unwrap()
}

#[test]
fn an_equal_key_view_renders_once_inside_the_comparison_pass() {
    let root = base(&[(
        "specs/a.mockup.ts",
        r#"
import { definePage } from '@mokly/mokly';
export default definePage({
  title: 'Page', description: '',
  render: () => '<!doctype html><html><head></head><body><p>Same</p></body></html>',
});
"#,
    )]);
    let modules = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../node_modules");
    link_directory(&modules, &root.path().join("node_modules"));
    let result = build(root.path(), &[], &[]);
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    let trace = records(&result);
    let end = pass(&trace, "ok");
    let fragments: Vec<_> = trace
        .iter()
        .enumerate()
        .filter(|(_, record)| record["stage"] == "render.fragment" && record["event"] == "end")
        .collect();
    assert_eq!(fragments.len(), 1, "{fragments:?}");
    let (position, fragment) = fragments[0];
    assert!(position < end);
    let parent = trace
        .iter()
        .find(|record| record["event"] == "start" && record["id"] == fragment["parentId"])
        .unwrap();
    assert_eq!(parent["stage"], "render.document");
    assert_eq!(parent["parentId"], trace[end]["id"]);
}

#[test]
fn a_base_failure_after_a_valid_view_keeps_head_output_without_a_generation() {
    let root = base(&[("specs/a.page.html", PAGE), ("specs/z.page.html", BAD_Z)]);
    write(root.path(), "specs/a.page.html", HEAD);
    write(root.path(), "specs/z.page.html", HEAD);
    let result = build(root.path(), &[], &[]);
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    assert!(
        String::from_utf8_lossy(&result.stdout)
            .contains("Changes unavailable · base validation failed")
    );
    pass(&records(&result), "error");
    assert_eq!(index(root.path())["comparisonUrl"], Value::Null);
    for route in ["a/index.html", "z/index.html"] {
        let page = fs::read_to_string(site(root.path()).join(namespace::generated(route))).unwrap();
        assert!(page.contains("<p>Current</p>"), "{page}");
    }
    assert!(
        !site(root.path())
            .join(routes::comparison_generations())
            .exists()
    );
}

#[test]
fn a_later_fatal_base_failure_prevents_unavailable_output() {
    let root = base(&[
        ("specs/a.page.html", BAD_A),
        ("specs/z.page.html", DYNAMIC_IMAGE_PAGE),
        ("specs/image.component.html", IMAGE),
        (
            "missing-z.svg",
            "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>",
        ),
    ]);
    let blob = Command::new("git")
        .current_dir(root.path())
        .args(["rev-parse", "HEAD:missing-z.svg"])
        .output()
        .unwrap();
    assert!(blob.status.success());
    let oid = String::from_utf8(blob.stdout).unwrap();
    let oid = oid.trim();
    fs::remove_file(
        root.path()
            .join(".git/objects")
            .join(&oid[..2])
            .join(&oid[2..]),
    )
    .unwrap();
    write(root.path(), "specs/a.page.html", HEAD);
    write(root.path(), "specs/z.page.html", HEAD);
    let result = build(root.path(), &[], &[]);
    assert_eq!(
        result.status.code(),
        Some(1),
        "{}",
        String::from_utf8_lossy(&result.stdout)
    );
    assert!(String::from_utf8_lossy(&result.stderr).contains("[mokly/git-failed]"));
    pass(&records(&result), "error");
    assert!(!site(root.path()).exists());
}

#[test]
fn head_failures_after_base_preparation_keep_all_head_diagnostics_in_route_order() {
    let root = base(&[("specs/a.page.html", PAGE), ("specs/z.page.html", PAGE)]);
    write(root.path(), "specs/a.page.html", BAD_A);
    write(root.path(), "specs/z.page.html", BAD_Z);
    let result = build(root.path(), &[], &[]);
    assert_eq!(result.status.code(), Some(1));
    let stderr = String::from_utf8_lossy(&result.stderr);
    let a = stderr
        .find("missing-a.svg")
        .expect("diagnostic for the first head route");
    let z = stderr
        .find("missing-z.svg")
        .expect("diagnostic for the second head route");
    assert!(a < z, "{stderr}");
    pass(&records(&result), "error");
    assert!(!site(root.path()).exists());
}

#[test]
fn a_base_view_of_a_replaced_kind_is_written_without_a_removed_detail() {
    let root = base(&[
        ("specs/a.page.html", PAGE),
        ("specs/compared.screen.html", COMPARED_BEFORE),
    ]);
    fs::remove_file(root.path().join("specs/a.page.html")).unwrap();
    write(
        root.path(),
        "specs/a.screen.html",
        "---\ntitle: Screen\n---\n<p>Current</p>",
    );
    write(root.path(), "specs/compared.screen.html", COMPARED_AFTER);
    let result = build(root.path(), &[], &[]);
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    pass(&records(&result), "ok");
    let index = index(root.path());
    assert_eq!(index["removedEntries"], serde_json::json!([]));
    let generation = site(root.path()).join(index["comparisonUrl"].as_str().unwrap());
    let before = routes::comparison_snapshot(
        ReviewSide::Before,
        &format!("{}/a/index.html", namespace::GENERATED_DIRECTORY),
    );
    let document = fs::read_to_string(generation.join(before)).unwrap();
    assert!(document.contains("<p>Before</p>"), "{document}");
    assert!(!generation.join("entries/a.json").exists());
}

#[test]
fn strict_failure_abandons_written_views_and_preserves_the_installed_output() {
    let root = base(&[("specs/a.page.html", PAGE)]);
    let original = build(root.path(), &[], &[]);
    assert!(original.status.success());
    let marker = fs::read(site(root.path()).join(MARKER)).unwrap();
    write(
        root.path(),
        "specs/z.screen.html",
        "---\ntitle: Warning\nprops: {count: 9007199254740993}\n---\n<p>{{count}}</p>",
    );
    let result = build(root.path(), &["--strict"], &[]);
    assert_eq!(result.status.code(), Some(1));
    let trace = records(&result);
    pass(&trace, "ok");
    assert!(
        !trace
            .iter()
            .any(|record| record["stage"] == "output.install")
    );
    assert_eq!(fs::read(site(root.path()).join(MARKER)).unwrap(), marker);
    let reservation = root
        .path()
        .join(".context/.mokly-export-reservations/locks/site");
    assert!(!reservation.exists());
    let failed_cleanup = build(
        root.path(),
        &["--strict"],
        &[("MOKLY_TEST_STATIC_FAULTS", "stage-cleanup")],
    );
    assert_eq!(failed_cleanup.status.code(), Some(1));
    let staged = reservation
        .join("stage")
        .join(namespace::generated("a/index.html"));
    assert!(
        staged.is_file(),
        "{}",
        String::from_utf8_lossy(&failed_cleanup.stderr)
    );
    assert_eq!(fs::read(site(root.path()).join(MARKER)).unwrap(), marker);
}
