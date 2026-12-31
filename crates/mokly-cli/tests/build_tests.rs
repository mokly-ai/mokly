//! The CLI builds mixed catalogues, supports disabled Changes, and fails closed without Node.

#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::process::{Command, Output};

use tempfile::TempDir;

#[path = "process_support/build_output.rs"]
mod build_output;
#[path = "process_support/progress.rs"]
mod progress;

use build_output::assert_successful_build;
use progress::{RENDERING, masked_stdout};

fn write(directory: &Path, path: &str, text: &str) {
    let path = directory.join(path);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn run(directory: &Path, args: &[&str], mode: &str) -> Output {
    Command::new(env!("CARGO_BIN_EXE_mokly"))
        .args(args)
        .current_dir(directory)
        .env("MOKLY_OUTPUT", mode)
        .env_remove("MOKLY_PROGRESS")
        .env("PATH", "")
        .env(
            "MOKLY_PACKAGE_ROOT",
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/mokly"),
        )
        .env_remove("MOKLY_NODE_EXECUTABLE")
        .env_remove("MOKLY_SIDECARS")
        .env_remove("CI")
        .output()
        .unwrap()
}

#[test]
fn explicit_dir_roots_do_not_start_node_for_discovery() {
    let directory = TempDir::new().unwrap();
    write(
        directory.path(),
        "mokly.config.json",
        r#"{"roots":[{"dir":"specs"}],"storybook":".storybook"}"#,
    );
    write(
        directory.path(),
        ".storybook/main.ts",
        "throw new Error('this explicit root does not need Storybook');",
    );
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1>\n",
    );
    let output = run(directory.path(), &["build", "--no-changes"], "plain");
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output.stderr.is_empty());
    assert!(directory.path().join("mokly-static/index.html").is_file());
}

#[test]
fn plain_and_rich_builds_report_only_the_work_performed() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1>\n",
    );
    write(directory.path(), "specs/guide.md", "# Guide\n");
    for mode in ["plain", "rich"] {
        let output = run(directory.path(), &["build", "--no-changes"], mode);
        assert_successful_build(directory.path(), mode, output);
        assert!(directory.path().join("mokly-static/index.html").is_file());
        assert!(
            directory
                .path()
                .join("mokly-static/mokly-viewer/index.json")
                .is_file()
        );
    }
}

#[test]
fn warnings_print_once_and_strict_fails_before_installation() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\nprops: {label: Hello}\n---\n<h1>Home</h1>\n",
    );
    write(directory.path(), "existing/sentinel.txt", "keep");
    let warning = "[mokly/warning] entry \"home\": prop \"label\" is not read by the body\n";
    let output = run(
        directory.path(),
        &["build", "--no-changes", "--out", ".context/site"],
        "plain",
    );
    assert_eq!(output.status.code(), Some(0));
    assert!(String::from_utf8_lossy(&output.stdout).contains("Built Mokly to .context/site"));
    assert_eq!(String::from_utf8(output.stderr).unwrap(), warning);
    let marker = fs::read(
        directory
            .path()
            .join(".context/site/.mokly-export-artifact"),
    )
    .unwrap();
    let output = run(
        directory.path(),
        &[
            "build",
            "--no-changes",
            "--strict",
            "--out",
            ".context/site",
        ],
        "plain",
    );
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(
        masked_stdout(&output.stdout),
        format!("{RENDERING}Rendering catalogue (<duration>)\nWriting static output…\n")
    );
    assert_eq!(
        String::from_utf8(output.stderr).unwrap(),
        format!("{warning}[mokly/build-invalid] 1 build warning with --strict\n")
    );
    assert_eq!(
        fs::read(
            directory
                .path()
                .join(".context/site/.mokly-export-artifact")
        )
        .unwrap(),
        marker
    );
    assert_eq!(
        fs::read_to_string(directory.path().join("existing/sentinel.txt")).unwrap(),
        "keep"
    );
    assert_eq!(
        fs::read_dir(directory.path().join("existing"))
            .unwrap()
            .count(),
        1
    );
}

#[cfg(target_os = "linux")]
#[test]
fn two_folders_whose_names_differ_only_in_other_bytes_print_different_lines() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(directory.path(), "specs/guide.md", "# Guide");
    for (folder, expected) in [
        (&b"site-\xff"[..], "Built Mokly to ./$'site-\\xFF' ("),
        ("site-\u{fffd}".as_bytes(), "Built Mokly to site-\u{fffd} ("),
    ] {
        let output = Command::new(env!("CARGO_BIN_EXE_mokly"))
            .args(["build", "--no-changes", "--out"])
            .arg(OsStr::from_bytes(folder))
            .current_dir(directory.path())
            .env("MOKLY_OUTPUT", "plain")
            .env_remove("MOKLY_PROGRESS")
            .output()
            .unwrap();
        let stdout = String::from_utf8(output.stdout).unwrap();
        assert!(stdout.contains(expected), "{stdout}");
    }
}

#[test]
fn config_search_and_explicit_paths_do_not_depend_on_the_package_directory() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(directory.path(), "specs/guide.md", "# Guide");
    fs::create_dir_all(directory.path().join("nested/deep")).unwrap();
    let output = run(
        &directory.path().join("nested/deep"),
        &["build", "--no-changes"],
        "plain",
    );
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    fs::rename(
        directory.path().join("mokly.config.json"),
        directory.path().join("catalogue.json"),
    )
    .unwrap();
    let output = run(
        &directory.path().join("nested/deep"),
        &["build", "--no-changes", "--config", "../../catalogue.json"],
        "plain",
    );
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn html_errors_report_the_exact_one_based_source_location() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<main><ui-missing></ui-missing></main>\n",
    );
    let output = run(directory.path(), &["build", "--no-changes"], "plain");
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(masked_stdout(&output.stdout), RENDERING);
    assert_eq!(
        String::from_utf8(output.stderr).unwrap(),
        "[mokly/build-invalid] specs/home.screen.html:4:7: [mokly/html-element] unknown element ui-missing\n"
    );
}

#[test]
fn javascript_without_node_cannot_report_a_complete_catalogue() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1>",
    );
    write(
        directory.path(),
        "specs/entry.mockup.ts",
        "export default definition;",
    );
    let output = run(directory.path(), &["build", "--no-changes"], "plain");
    assert_eq!(output.status.code(), Some(1));
    assert!(
        String::from_utf8(output.stderr)
            .unwrap()
            .contains("node is unavailable")
    );
    assert_eq!(masked_stdout(&output.stdout), RENDERING);
}

#[test]
fn render_warnings_survive_a_later_failure_and_hide_internal_error_prefixes() {
    let directory = TempDir::new().unwrap();
    write(directory.path(), "mokly.config.json", "{}");
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<label><div to=\"home\">Home</div></label><a href=\"#missing\">Missing</a>",
    );
    let output = run(directory.path(), &["build", "--no-changes"], "plain");
    assert_eq!(output.status.code(), Some(1));
    let error = String::from_utf8(output.stderr).unwrap();
    assert_eq!(error.matches("[mokly/warning]").count(), 2);
    assert!(error.contains("MockLink child control is inside <label>"));
    assert!(error.contains("missing anchor"));
    assert!(!error.contains("[mokly-graph/"));
    assert!(!error.contains("[mokly-html"));
    assert!(error.find("[mokly/warning]").unwrap() < error.find("[mokly/build-invalid]").unwrap());
}

#[test]
fn a_renderer_only_catalogue_requires_node_for_its_source_inventory() {
    let directory = TempDir::new().unwrap();
    write(
        directory.path(),
        "mokly.config.json",
        r#"{"renderer":"./renderer.source.tsx"}"#,
    );
    write(
        directory.path(),
        "renderer.source.tsx",
        "import './helper.js'; export default {};",
    );
    write(
        directory.path(),
        "helper.js",
        "export const secret = 'private source';",
    );
    write(
        directory.path(),
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<a href=\"../../helper.js\">Helper</a>",
    );
    let output = run(directory.path(), &["build", "--no-changes"], "plain");
    assert_eq!(output.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&output.stderr).contains("node is unavailable"));
    assert_eq!(masked_stdout(&output.stdout), RENDERING);
}
