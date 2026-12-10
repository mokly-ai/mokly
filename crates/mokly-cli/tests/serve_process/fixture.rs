//! Shared inputs and isolated environment for native Serve process tests.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Stdio;

use tokio::process::Command;

use super::cache::Cache;
use super::html::write;

/// Write an executable script `name` under `directory` that appends a line to
/// `marker` and exits 1, so that a test can tell whether the program started.
pub(super) fn marking_program(directory: &Path, name: &str, marker: &Path) {
    write(
        directory,
        name,
        &format!(
            "#!/bin/sh\necho started >> '{}'\nexit 1\n",
            marker.display()
        ),
    );
    fs::set_permissions(directory.join(name), fs::Permissions::from_mode(0o755)).unwrap();
}

pub(super) fn prepare(root: &Path) {
    write(
        root,
        "mokly.config.json",
        r#"{"stylesheets":[{"match":"**","stylesheets":["styles.css","theme.css"]}]}"#,
    );
    write(root, "styles.css", "button { color: blue; }");
    write(root, "theme.css", "h1 { margin: 0; }");
    write(
        root,
        "specs/button.component.html",
        "---\ntitle: Button\nelement: ui-button\npropSchema: {type: object, additionalProperties: false, properties: {label: {type: string}}, required: [label]}\nprops: {label: Saved}\n---\n<button>{{label}}</button>",
    );
    write(
        root,
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1><ui-button label=\"Home\"></ui-button>",
    );
    write(
        root,
        "viewer/browser.manifest.json",
        r#"{"schemaVersion":1,"modules":["shell.js","frame-probe.js"]}"#,
    );
    for path in [
        "viewer/browser/shell.js",
        "viewer/browser/frame-probe.js",
        "viewer/shell.css",
        "viewer/assets/fonts/Geist-Variable.woff2",
        "viewer/assets/fonts/GeistMono-Variable.woff2",
        "viewer/assets/brand.svg",
    ] {
        write(root, path, "");
    }
}

pub(super) fn command(root: &Path, cache: &Cache, output: &str, args: &[&str]) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .args(args)
        .current_dir(root)
        .envs(cache.environment())
        .env("MOKLY_OUTPUT", output)
        .env("PATH", "")
        .env("LC_ALL", "C")
        .env("TZ", "UTC")
        .env(
            "MOKLY_PACKAGE_ROOT",
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/mokly"),
        )
        .env_remove("MOKLY_NODE_EXECUTABLE")
        .env("MOKLY_VIEWER_DIST", root.join("viewer"))
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_SIDECAR_TIMEOUT_MS")
        .env_remove("MOKLY_PROGRESS")
        .env_remove("MOKLY_LIFELINE")
        .env_remove("CI")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    command
}
