//! Completed input names map to dependency owners independently of their file suffix.

use std::collections::{BTreeMap, BTreeSet};

use crate::dependency_inputs::{directory, keep, link};

#[test]
fn bundle_inputs_map_aliases_nested_importers_and_extensionless_stylesheets() {
    let aliases = BTreeMap::from([
        ("node_modules".into(), "node_modules".into()),
        (
            "app/node_modules".into(),
            "node_modules/.mokly-roots/1".into(),
        ),
    ]);
    for (path, expected) in [
        ("node_modules/theme/style", Some("node_modules")),
        ("node_modules/theme/theme.CSS", Some("node_modules")),
        (
            "node_modules/.mokly-roots/1/theme/style",
            Some("app/node_modules"),
        ),
        (
            "packages/ui/node_modules/theme/font.woff2",
            Some("packages/ui/node_modules"),
        ),
        ("specs/local.css", None),
        ("../outside/node_modules/theme.css", None),
        ("node_modules/.mokly-roots/2/theme/style", None),
    ] {
        assert_eq!(directory(path, &aliases).as_deref(), expected, "{path}");
    }
}

#[test]
fn a_linked_input_has_the_repository_path_of_its_logical_name() {
    let aliases = BTreeMap::from([
        ("app/node_modules".into(), "node_modules".into()),
        ("node_modules".into(), "node_modules/.mokly-roots/1".into()),
    ]);
    let nested = "node_modules/ui/skin.css";
    let mut files = BTreeMap::new();
    for path in [
        nested,
        "node_modules/theme/skin.css",
        "node_modules/.mokly-roots/1/ui/skin.css",
        "packages/ui/node_modules/theme/skin.css",
        "packages/ui/skin.css",
    ] {
        link(&mut files, path, &aliases);
    }
    let reported = [nested.to_owned(), "packages/ui/skin.css".to_owned()];
    keep(&mut files, &reported);

    let paths = |paths: &[&str]| paths.iter().map(|path| (*path).into()).collect();
    let expected: BTreeMap<String, BTreeSet<String>> = BTreeMap::from([
        (
            nested.into(),
            paths(&["app/node_modules/ui/skin.css", nested]),
        ),
        (
            "node_modules/theme/skin.css".into(),
            paths(&["app/node_modules/theme/skin.css"]),
        ),
        (
            "node_modules/.mokly-roots/1/ui/skin.css".into(),
            paths(&["node_modules/ui/skin.css"]),
        ),
    ]);
    assert_eq!(files, expected);
}

#[test]
fn a_linked_input_keeps_a_name_that_is_a_path_of_its_dependency_root() {
    let aliases = BTreeMap::from([
        ("node_modules".into(), "node_modules".into()),
        ("tools/node_modules".into(), "node_modules".into()),
    ]);
    let mut files = BTreeMap::new();
    link(&mut files, "node_modules/ui/skin.css", &aliases);
    assert_eq!(files, BTreeMap::new());
}
