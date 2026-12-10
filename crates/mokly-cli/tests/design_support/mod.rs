//! Fixture preparation and sequential scenarios use current sources, never project history.

use std::fs;
use std::path::{Path, PathBuf};

use tempfile::TempDir;

use crate::changes_support::{git, write};

mod callers;
mod delivery;
mod matrix;
mod native;
mod scopes;
mod shared;

/// Register an isolated base with all attribution inputs and their linked notes.
pub fn fixture() -> TempDir {
    let directory = TempDir::new().unwrap();
    let workspace = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    copy_tree(
        &workspace.join("tests/fixtures/attribution"),
        directory.path(),
    );
    write(
        directory.path(),
        "package.json",
        r#"{"name":"design-attribution-fixture","private":true,"type":"module"}"#,
    );
    write(directory.path(), ".gitignore", "node_modules/\n.context/\n");
    callers::seed(directory.path());
    delivery::seed(directory.path());
    #[cfg(unix)]
    std::os::unix::fs::symlink(
        workspace.join("node_modules"),
        directory.path().join("node_modules"),
    )
    .unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_dir(
        workspace.join("node_modules"),
        directory.path().join("node_modules"),
    )
    .unwrap();
    git(directory.path(), &["init", "--initial-branch=fixture-base"]);
    commit(directory.path(), "registered fixture base");
    git(directory.path(), &["switch", "-c", "fixture-head"]);
    directory
}

fn copy_tree(source: &Path, target: &Path) {
    fs::create_dir_all(target).unwrap();
    for entry in fs::read_dir(source).unwrap() {
        let entry = entry.unwrap();
        let path = target.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_tree(&entry.path(), &path);
        } else {
            fs::copy(entry.path(), path).unwrap();
        }
    }
}

fn commit(root: &Path, label: &str) {
    git(root, &["add", "."]);
    git(
        root,
        &[
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.test",
            "commit",
            "--allow-empty",
            "-m",
            label,
        ],
    );
}

pub fn run(root: &Path) {
    {
        let session = native::Session::new(root);
        commit(root, "unchanged registered fixture head");
        let baseline = session.compare(root);
        assert!(baseline.snapshot.changed_entries.is_empty());
        assert!(baseline.review.affected.is_empty());
        let expected = scopes::check(&baseline);
        scopes::own_props(&baseline);
        matrix::temporary(&baseline);
        shared::run(root, &session, &expected);
        delivery::run(root, &session);
        matrix::run(root, &session, &baseline);
    }
}

fn edit(
    root: &Path,
    session: &native::Session,
    label: &str,
    edits: &[(&str, String)],
    check: &dyn Fn(&mokly_compare::comparison_types::ComparisonResult),
) {
    let originals: Vec<_> = edits
        .iter()
        .map(|(path, _)| fs::read(root.join(path)).ok())
        .collect();
    for (path, text) in edits {
        write(root, path, text);
    }
    commit(root, label);
    println!("Attribution scenario: {label}");
    let result = session.compare(root);
    scopes::check(&result);
    check(&result);
    for ((path, _), original) in edits.iter().zip(originals) {
        match original {
            Some(bytes) => fs::write(root.join(path), bytes).unwrap(),
            None => fs::remove_file(root.join(path)).unwrap(),
        }
    }
}

fn text(root: &Path, path: &str) -> String {
    fs::read_to_string(root.join(path)).unwrap()
}
