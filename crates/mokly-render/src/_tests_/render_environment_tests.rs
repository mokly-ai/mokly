//! Render environment resolution, runtime packages, and CSS class maps.

use std::collections::BTreeMap;

use mokly_sidecar::results::Module;

use super::render_environment_support::{derive, maps, params, result};
use super::{package, resolution};

#[test]
fn equal_settings_under_two_source_roots_share_one_environment() {
    let react = "/work/repo/node_modules/react/index.js";
    let head = derive(
        &params("/work/repo"),
        &result("/work/repo/node_modules", react),
        &maps("x"),
    );
    let base = derive(
        &params("/cache/base"),
        &result("/work/repo/node_modules", react),
        &maps("x"),
    );
    assert_eq!(head.environment, base.environment);
}

#[test]
fn another_installation_or_runtime_package_changes_the_environment() {
    let react = "/work/repo/node_modules/react/index.js";
    let head = derive(
        &params("/work/repo"),
        &result("/work/repo/node_modules", react),
        &maps("x"),
    );
    let installed = derive(
        &params("/cache/base"),
        &result("/cache/install/node_modules", react),
        &maps("x"),
    );
    let peer = derive(
        &params("/work/repo"),
        &result(
            "/work/repo/node_modules",
            "/work/repo/node_modules/react/cjs.js",
        ),
        &maps("x"),
    );
    assert_ne!(head.environment, installed.environment);
    assert_ne!(head.environment, peer.environment);
}

#[test]
fn class_map_digests_change_only_for_the_changed_stylesheet() {
    let react = "/work/repo/node_modules/react/index.js";
    let before = derive(&params("/r"), &result("/r/node_modules", react), &maps("x"));
    let after = derive(&params("/r"), &result("/r/node_modules", react), &maps("y"));
    assert_ne!(
        before.class_map_digests["a.module.css"],
        after.class_map_digests["a.module.css"]
    );
    assert_eq!(
        before.class_map_digests["b.module.css"],
        after.class_map_digests["b.module.css"]
    );
    assert_eq!(before.environment, after.environment);
}

#[test]
fn resolution_leaves_out_the_state_files_that_depend_on_the_checkout_folder() {
    let names = [
        "node_modules/.package-lock.json",
        "node_modules/.mokly-roots/1/.package-lock.json",
        "node_modules/.mokly-roots/installed/node_modules/.package-lock.json",
        "node_modules/.yarn-state.yml",
        ".yarn/install-state.gz",
        "app/.yarn/install-state.gz",
        "data/.package-lock.json",
        "data/a.package-lock.json",
    ];
    let inputs = names.map(|name| (name.to_owned(), Some("state".to_owned())));
    let keyed = resolution(&BTreeMap::from(inputs), &[], &BTreeMap::new());
    assert_eq!(
        keyed.keys().collect::<Vec<_>>(),
        [
            "data/.package-lock.json",
            "data/a.package-lock.json",
            "node_modules/.yarn-state.yml"
        ]
    );
}

#[test]
fn resolution_names_drop_the_installed_prefix_previews_and_absent_files() {
    let inputs = BTreeMap::from([
        (
            "node_modules/.mokly-roots/installed/node_modules/pkg/package.json".to_owned(),
            Some("pkg".to_owned()),
        ),
        ("package.json".to_owned(), Some("root".to_owned())),
        ("specs/tsconfig.json".to_owned(), None),
        (
            ".storybook/preview.tsx".to_owned(),
            Some("preview".to_owned()),
        ),
    ]);
    assert_eq!(
        resolution(
            &inputs,
            &[preview(".storybook/preview.tsx")],
            &BTreeMap::from([(".storybook".into(), Some(".storybook/preview.tsx".into()))]),
        ),
        BTreeMap::from([
            ("node_modules/pkg/package.json".to_owned(), "pkg".to_owned()),
            ("package.json".to_owned(), "root".to_owned()),
        ])
    );
}

#[test]
fn runtime_package_names_drop_subpaths_and_keep_scopes() {
    assert_eq!(package("react-dom/server"), "react-dom");
    assert_eq!(
        package("@emotion/server/create-instance"),
        "@emotion/server"
    );
    assert_eq!(package("react"), "react");
}

#[test]
fn only_the_named_folders_drop_candidates_including_the_lower_priority_files() {
    let inputs = BTreeMap::from([
        (".storybook/preview.js".into(), Some("root".into())),
        (".storybook/preview.tsx".into(), Some("unused".into())),
        (
            "packages/ui/.storybook/preview.js".into(),
            Some("linked".into()),
        ),
        (
            "packages/ui/.storybook/preview.tsx".into(),
            Some("imported".into()),
        ),
    ]);
    assert_eq!(
        resolution(
            &inputs,
            &[
                preview(".storybook/preview.js"),
                preview("packages/ui/.storybook/preview.tsx"),
                preview("packages/ui/linked/preview.js"),
            ],
            &BTreeMap::from([
                (".storybook".into(), Some(".storybook/preview.js".into())),
                ("packages/ui/.storybook".into(), None),
            ]),
        ),
        BTreeMap::from([
            ("packages/ui/.storybook/preview.js".into(), "linked".into()),
            (
                "packages/ui/.storybook/preview.tsx".into(),
                "imported".into()
            ),
        ])
    );
}

fn preview(path: &str) -> Module {
    Module {
        path: path.into(),
        imports: Vec::new(),
        digest: None,
        imported_asset: None,
        linked_names: None,
        package_import: None,
        value_imports: None,
    }
}
