//! Copy the example inputs; optional mutations touch only the temporary copy.

use std::env;
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::symlink;
#[cfg(windows)]
use std::os::windows::fs::symlink_dir;
use std::path::{Path, PathBuf};
use std::process::Command;

use tempfile::TempDir;

const ACTION_SOURCE: &str = "examples/basic/src/components/action/action.mokly.tsx";

/// Workspace containing the built packages and authored example.
pub(super) fn workspace() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// Isolate the demo sources and keep optional defect injection local to one run.
pub(super) fn copy() -> TempDir {
    let directory = TempDir::new().unwrap();
    let workspace = workspace();
    let files = Command::new("git")
        .args([
            "ls-files",
            "-z",
            "--cached",
            "--others",
            "--exclude-standard",
            "--",
            ".gitignore",
            "examples/basic/.browserslistrc",
            "examples/basic/README.md",
            "examples/basic/mokly.config.json",
            "examples/basic/notes.md",
            "examples/basic/postcss.config.mjs",
            "examples/basic/renderer.tsx",
            "examples/basic/theme.ts",
            "examples/basic/specs/catalogue.tsx",
            "examples/basic/specs/document.tsx",
            "examples/basic/specs/example",
            "examples/basic/src/components",
            "examples/imported-assets",
            ":(glob)examples/basic/styles*.css",
            ":(glob)examples/basic/workspace*.css",
            "examples/basic/example-components.css",
        ])
        .current_dir(&workspace)
        .output()
        .unwrap();
    assert!(files.status.success());
    for name in files
        .stdout
        .split(|byte| *byte == 0)
        .filter(|name| !name.is_empty())
    {
        let name = str::from_utf8(name).unwrap();
        let target = directory.path().join(name);
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::copy(workspace.join(name), target).unwrap();
    }
    fs::write(
        directory.path().join("package.json"),
        r#"{"private":true,"type":"module"}"#,
    )
    .unwrap();
    #[cfg(unix)]
    symlink(
        workspace.join("node_modules"),
        directory.path().join("node_modules"),
    )
    .unwrap();
    #[cfg(windows)]
    symlink_dir(
        workspace.join("node_modules"),
        directory.path().join("node_modules"),
    )
    .unwrap();
    seed_action(directory.path());
    directory
}

fn seed_action(root: &Path) {
    let path = root.join(ACTION_SOURCE);
    let original = fs::read_to_string(&path).unwrap();
    let saved = "const defaults = { ...base, hint:";
    assert_eq!(original.matches(saved).count(), 1);
    let mut source = original.replace(
        saved,
        "const defaults = { ...base, destination: \"details\", hint:",
    );
    if let Ok(mutation) = env::var("MOKLY_TEST_DESIGN_MUTATION") {
        assert_eq!(mutation, "own-props", "unknown example mutation");
        let destination = "const destination = props.destination;";
        assert_eq!(source.matches(destination).count(), 1);
        source = source.replace(
            destination,
            "const destination = props.destination ?? \"details\";",
        );
    }
    fs::write(path, source).unwrap();
}
