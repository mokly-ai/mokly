//! The names that need no Node process to know that they give no file of the repository.

use std::fs;

use super::installed;

#[test]
fn only_a_name_that_can_give_a_repository_file_needs_a_lookup() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    let repository = root.join("repository");
    for path in [
        "repository/node_modules/tool",
        "repository/node_modules/@scope/tool",
        "repository/packages/own",
        "node_modules/above",
    ] {
        fs::create_dir_all(root.join(path)).unwrap();
    }
    for file in ["hooks.mjs", "node_modules/tool/index.js"] {
        fs::write(repository.join(file), "").unwrap();
    }
    fs::write(root.join("outside.cjs"), "").unwrap();
    let absolute = |path: &str| root.join(path).to_str().unwrap().to_owned();
    for (name, expected) in [
        ("tool".to_owned(), true),
        ("tool/register".to_owned(), true),
        ("@scope/tool/register".to_owned(), true),
        ("above".to_owned(), true),
        (absolute("outside.cjs"), true),
        (absolute("repository/node_modules/tool/index.js"), true),
        ("unknown".to_owned(), false),
        ("./hooks.mjs".to_owned(), false),
        ("../outside.cjs".to_owned(), false),
        (absolute("repository/hooks.mjs"), false),
        (
            format!("file://{}", absolute("repository/hooks.mjs")),
            false,
        ),
    ] {
        assert_eq!(installed(&repository, &name), expected, "{name}");
    }
}

#[cfg(unix)]
#[test]
fn a_linked_workspace_package_needs_a_lookup() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    fs::create_dir_all(root.join("packages/own")).unwrap();
    fs::create_dir_all(root.join("node_modules")).unwrap();
    std::os::unix::fs::symlink(root.join("packages/own"), root.join("node_modules/own")).unwrap();
    assert!(!installed(&root, "own"));
}
