//! Missing and blocked stylesheet inputs, and the package that an error names.

use std::collections::BTreeMap;

use crate::resolver::ImportResolver;

use super::resolver_with_files;

const THEME_LINK: [(&str, &str); 1] = [("node_modules/theme", "packages/theme")];

#[test]
fn only_package_imports_with_a_reachable_layout_name_the_override() {
    let mut resolver = resolver_with_files(
        &[
            ("package.json", r#"{"name":"catalogue"}"#),
            (
                "packages/theme/package.json",
                r#"{"name":"workspace-theme","exports":{"./colors":"./esm/skin.css"}}"#,
            ),
        ],
        &THEME_LINK,
    );
    let error = resolver
        .resolve("styles/entry.css", "theme-alias/colors")
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-css/build-invalid] could not resolve CSS @import in styles/entry.css: theme-alias/colors; set moduleResolution.sourcePackages for workspace-theme"
    );
    let error = resolver
        .resolve("styles/entry.css", "./missing.css")
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-css/build-invalid] could not resolve CSS @import in styles/entry.css: ./missing.css; use an existing stylesheet inside repoRoot"
    );
    resolver.settings.source_packages = vec![
        BTreeMap::from([(
            "workspace-theme".into(),
            Some(BTreeMap::from([("esm".into(), "missing".into())])),
        )]),
        BTreeMap::from([("workspace-theme".into(), None)]),
    ];
    let error = resolver
        .resolve("styles/entry.css", "theme-alias/colors")
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-css/build-invalid] could not resolve CSS @import in styles/entry.css: theme-alias/colors; use an existing stylesheet inside repoRoot"
    );
}

#[test]
fn a_missing_default_entry_keeps_the_local_path_message() {
    let default_entry = resolver_with_files(
        &[
            ("package.json", r#"{"name":"catalogue"}"#),
            (
                "packages/theme/package.json",
                r#"{"name":"workspace-theme"}"#,
            ),
        ],
        &THEME_LINK,
    );
    let error = default_entry
        .resolve("styles/entry.css", "theme-alias")
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-css/build-invalid] could not resolve CSS @import in styles/entry.css: theme-alias; use an existing stylesheet inside repoRoot"
    );
}

#[test]
fn style_exports_select_and_block_the_same_targets_as_esbuild() {
    for (exports, expected) in [
        (r#"{"module":null,"default":"./a.css"}"#, None),
        (
            r#"{"module":{"x":null},"default":"./a.css"}"#,
            Some("a.css"),
        ),
        (r#"{"module":[null],"default":"./a.css"}"#, None),
        (r#"{"module":[],"default":"./a.css"}"#, None),
        (
            r#"{"module":[null,{"x":"./b.css"}],"default":"./a.css"}"#,
            None,
        ),
        (
            r#"{"module":[{"x":"./b.css"}],"default":"./a.css"}"#,
            Some("a.css"),
        ),
        (
            r#"{"module":[null,"./b.css"],"default":"./a.css"}"#,
            Some("b.css"),
        ),
        (
            r#"{"module":["bad","./b.css"],"default":"./a.css"}"#,
            Some("b.css"),
        ),
        (r#"{"module":"bad","default":"./a.css"}"#, None),
        (r#"{"module":"./x/../b.css","default":"./a.css"}"#, None),
        (
            r#"{"module":"./node_modules/b.css","default":"./a.css"}"#,
            None,
        ),
        (r#"{"module":5,"default":"./a.css"}"#, None),
        (r#"{"import":null,"default":"./a.css"}"#, Some("a.css")),
        (
            r#"{"import":{"style":null},"default":"./a.css"}"#,
            Some("a.css"),
        ),
        (r#"{".":null,"./*":"./*.css"}"#, None),
        ("null", Some("main.css")),
        ("5", None),
    ] {
        let manifest = format!(r#"{{"name":"theme","style":"./main.css","exports":{exports}}}"#);
        let resolver = resolver_with_files(
            &[
                ("node_modules/theme/package.json", manifest.as_str()),
                ("node_modules/theme/main.css", ""),
                ("node_modules/theme/a.css", ""),
                ("node_modules/theme/b.css", ""),
                ("node_modules/theme/node_modules/b.css", ""),
            ],
            &[],
        );
        assert_eq!(
            resolver.resolve("styles/entry.css", "theme").ok(),
            expected.map(|file| format!("node_modules/theme/{file}")),
            "{exports}"
        );
    }
}

#[test]
fn a_blocked_style_export_hides_wider_patterns_and_outer_package_copies() {
    let resolver = resolver_with_files(
        &[
            (
                "styles/node_modules/theme/package.json",
                r#"{"name":"theme","exports":{"./dark/*":null,"./*":"./*.css"}}"#,
            ),
            ("styles/node_modules/theme/light.css", ""),
            ("styles/node_modules/theme/dark/skin.css", ""),
            ("node_modules/theme/dark/skin", ""),
        ],
        &[],
    );
    assert_eq!(
        resolver.resolve("styles/entry.css", "theme/light").unwrap(),
        "styles/node_modules/theme/light.css"
    );
    let error = resolver
        .resolve("styles/entry.css", "theme/dark/skin")
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-css/build-invalid] could not resolve CSS @import in styles/entry.css: theme/dark/skin; use an existing stylesheet inside repoRoot"
    );
}
