//! A small HTML catalogue for tests of terminal output.

use std::fs;
use std::path::Path;

/// Write the catalogue and its viewer files under `root`.
pub(super) fn fixture(root: &Path) {
    for (path, bytes) in [
        ("mokly.config.json", "{}"),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<h1>Home</h1>",
        ),
        (
            "viewer/browser.manifest.json",
            r#"{"schemaVersion":1,"modules":["shell.js","frame-probe.js"]}"#,
        ),
        ("viewer/browser/shell.js", ""),
        ("viewer/browser/frame-probe.js", ""),
        ("viewer/shell.css", ""),
        ("viewer/assets/fonts/Geist-Variable.woff2", ""),
        ("viewer/assets/fonts/GeistMono-Variable.woff2", ""),
        ("viewer/assets/brand.svg", "<svg/>"),
    ] {
        let path = root.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, bytes).unwrap();
    }
}
