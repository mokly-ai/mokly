//! The names that need no Node process to know that they give no file of the repository.

use std::fs;

use super::{manifest, package, place_in_packages, tool};

#[test]
fn only_a_name_that_can_give_a_repository_file_needs_a_lookup() {
    let folder = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(folder.path()).unwrap();
    let repository = root.join("repository");
    for path in [
        "repository/node_modules/tool",
        "repository/node_modules/@scope/tool",
        "repository/node_modules/itself",
        "repository/packages/own",
        "node_modules/above",
    ] {
        fs::create_dir_all(root.join(path)).unwrap();
    }
    for file in ["hooks.mjs", "node_modules/tool/index.js"] {
        fs::write(repository.join(file), "").unwrap();
    }
    fs::write(root.join("outside.cjs"), "").unwrap();
    fs::write(repository.join("package.json"), r#"{"name":"itself"}"#).unwrap();
    fs::write(repository.join(".pnp.cjs"), "").unwrap();
    let absolute = |path: &str| root.join(path).to_str().unwrap().to_owned();
    let address = |path: &str| {
        let start = if cfg!(windows) { "file:///" } else { "file://" };
        format!("{start}{}", absolute(path))
    };
    for (name, expected) in [
        ("tool".to_owned(), true),
        ("tool/register".to_owned(), true),
        ("@scope/tool/register".to_owned(), true),
        ("above".to_owned(), true),
        (absolute("outside.cjs"), true),
        (absolute("repository/node_modules/tool/index.js"), true),
        ("unknown".to_owned(), false),
        ("itself/hooks".to_owned(), false),
        ("./hooks.mjs".to_owned(), false),
        ("./hooks".to_owned(), false),
        ("../outside.cjs".to_owned(), true),
        ("./node_modules/tool/index.js".to_owned(), true),
        ("./node_modules/tool/index".to_owned(), true),
        ("./gone".to_owned(), false),
        (absolute("repository/.pnp.cjs"), true),
        (absolute("repository/hooks.mjs"), false),
        (address("repository/hooks.mjs"), false),
        (address("repository/node_modules/tool/index.js"), true),
        (address("repository/node_modules/tool/index.js?a"), false),
    ] {
        assert_eq!(tool(&repository, &name).is_some(), expected, "{name}");
    }
}

#[test]
fn a_module_of_a_package_has_one_place_on_each_computer() {
    for (name, expected) in [
        ("tool/register", Some("tool/register")),
        ("./node_modules/tool/a.js", Some("tool/a.js")),
        ("/home/node_modules/tool/a.js?b", Some("tool/a.js?b")),
        ("file:///C:/own/node_modules/tool/a.js", Some("tool/a.js")),
        (r"C:\own\node_modules\tool\a.js", Some(r"tool\a.js")),
        ("./.pnp.cjs", None),
        ("/outside/tool.js", None),
    ] {
        assert_eq!(place_in_packages(name), expected, "{name}");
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
    assert!(tool(&root, "own").is_none());
}

#[test]
fn the_nearest_manifest_with_a_version_names_the_package_of_a_file() {
    let folder = tempfile::tempdir().unwrap();
    let root = folder.path();
    let tool = root.join("node_modules/@scope/tool");
    let inner = tool.join("node_modules/inner");
    fs::create_dir_all(tool.join("dist/esm")).unwrap();
    fs::create_dir_all(&inner).unwrap();
    for (file, text) in [
        (
            root.join("package.json"),
            r#"{"name":"own","version":"1.0.0"}"#,
        ),
        (
            tool.join("package.json"),
            r#"{"name":"@scope/tool","version":"2.0.0"}"#,
        ),
        (tool.join("dist/esm/package.json"), r#"{"type":"module"}"#),
    ] {
        fs::write(file, text).unwrap();
    }
    let found = manifest(&tool.join("dist/esm/index.js")).unwrap();
    assert_eq!(package(&found), Some("@scope/tool@2.0.0".to_owned()));
    assert_eq!(manifest(&inner.join("index.js")), None);
}
