//! Build small Git checkouts and viewer assets for real CLI process tests.

use std::fs;
use std::path::Path;
use std::process::Command;

pub(super) fn git(root: &Path, args: &[&str]) -> String {
    let result = Command::new("git")
        .current_dir(root)
        .args(args)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("LC_ALL", "C")
        .output()
        .unwrap();
    assert!(
        result.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&result.stderr)
    );
    String::from_utf8_lossy(&result.stdout).into_owned()
}

pub(super) fn init(root: &Path) {
    git(root, &["init", "--initial-branch=main"]);
}

pub(super) fn commit(root: &Path) -> String {
    git(
        root,
        &[
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "commit",
            "--no-gpg-sign",
            "--allow-empty",
            "-m",
            "Fixture commit",
        ],
    );
    git(root, &["rev-parse", "HEAD"]).trim_end().into()
}

/// Install the configuration, a screen, and the viewer files that serve reads.
pub(super) fn write_viewer(root: &Path) {
    write(root, "mokly.config.json", "{}");
    write(
        root,
        "specs/home.screen.html",
        "---\ntitle: Home\n---\n<h1>Home</h1>",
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

fn write(root: &Path, name: &str, contents: &str) {
    let path = root.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, contents).unwrap();
}
