//! A folder gives the stylesheet that its own manifest names, also behind a package path.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

#[test]
fn a_folder_reads_the_entry_fields_of_its_own_manifest_before_its_index_files() {
    let mut resolver = resolver_with_files(
        &[
            ("package.json", r#"{"style":"site.css"}"#),
            ("site.css", ""),
            ("styles/dark/package.json", r#"{"style":"./skin.css"}"#),
            ("styles/dark/skin.css", ""),
            ("styles/dark/index.css", ""),
            ("styles/light/package.json", r#"{"style":"./skin.css"}"#),
            ("styles/light/skin.css", ""),
            ("styles/light.css", ""),
            ("styles/nested/package.json", r#"{"style":"../dark"}"#),
            ("styles/nested/index.css", ""),
            (
                "styles/gone/package.json",
                r#"{"style":"./gone.css","main":"."}"#,
            ),
            ("styles/gone/index.css", ""),
            (
                "styles/split/package.json",
                r#"{"style":"./dark\\x/../index.web.css"}"#,
            ),
            ("styles/split/index.css", ""),
            ("styles/colon/package.json", r#"{"style":"./e:f.css"}"#),
            ("styles/colon/e:f.css", ""),
            ("styles/colon/index.css", ""),
            (
                "node_modules/a:b/package.json",
                r#"{"style":"c:d/../skin.css"}"#,
            ),
            ("node_modules/a:b/skin.css", ""),
            ("node_modules/a:b/index.css", ""),
            ("styles/split/index.web.css", ""),
            ("node_modules/theme/dark/package.json", r#"{"main":"skin"}"#),
            ("node_modules/theme/dark/skin.css", ""),
            ("node_modules/theme/dark/index.css", ""),
            (
                "node_modules/map/package.json",
                r#"{"exports":{"./folders/":"./","./exact":"./dark"}}"#,
            ),
            ("node_modules/map/dark/package.json", r#"{"style":"skin"}"#),
            ("node_modules/map/dark/skin.css", ""),
            ("node_modules/map/dark/index.css", ""),
            ("node_modules/beside/package.json", r#"{"style":"a.css"}"#),
            ("node_modules/beside/a.css", ""),
            ("node_modules/beside.css", ""),
            ("packages/linked/package.json", r#"{"name":"linked"}"#),
            (
                "packages/linked/dark/package.json",
                r#"{"style":"../dist/dark.css"}"#,
            ),
            ("packages/linked/dark/index.css", ""),
            ("packages/linked/src/dark.css", ""),
        ],
        &[
            ("node_modules/linked", "packages/linked"),
            ("styles/link", "styles/dark"),
        ],
    );
    resolver
        .settings
        .aliases
        .insert("alias".into(), "theme/dark".into());
    for (request, expected) in [
        ("./dark", "styles/dark/skin.css"),
        ("dark", "styles/dark/skin.css"),
        ("..", "site.css"),
        ("./light", "styles/light.css"),
        ("./nested", "styles/dark/index.css"),
        ("./gone", "styles/gone/index.css"),
        ("./split", "styles/split/index.css"),
        ("./link", "styles/link/index.css"),
        ("a:b", "node_modules/a:b/skin.css"),
        ("./colon", "styles/colon/index.css"),
        ("theme/dark", "node_modules/theme/dark/skin.css"),
        ("alias", "node_modules/theme/dark/skin.css"),
        ("map/folders/dark", "node_modules/map/dark/skin.css"),
        ("map/exact", "node_modules/map/dark/index.css"),
        ("beside", "node_modules/beside.css"),
        ("linked/dark", "packages/linked/src/dark.css"),
    ] {
        assert_eq!(
            resolver
                .resolve("styles/entry.css", request)
                .ok()
                .as_deref(),
            Some(expected),
            "{request}"
        );
    }
}

#[test]
fn a_package_path_without_exports_drops_its_empty_and_dot_segments() {
    let resolver = resolver_with_files(
        &[
            ("node_modules/theme/colors.css", ""),
            ("node_modules/theme/dark/index.css", ""),
            ("node_modules/theme/local.css", ""),
            ("styles/theme/local/index.css", ""),
        ],
        &[],
    );
    for (request, expected) in [
        ("theme/colors/", "node_modules/theme/colors.css"),
        ("theme/dark/", "node_modules/theme/dark/index.css"),
        ("theme//dark", "node_modules/theme/dark/index.css"),
        ("theme/dark/../colors", "node_modules/theme/colors.css"),
        ("theme/local/", "styles/theme/local/index.css"),
    ] {
        assert_eq!(
            resolver.resolve("styles/entry.css", request).ok(),
            Some(expected.into()),
            "{request}"
        );
    }
}

#[test]
fn a_path_beside_a_stylesheet_that_ends_in_a_slash_or_a_dot_segment_names_a_folder() {
    let resolver = resolver_with_files(
        &[
            ("index.css", ""),
            ("dark.css", ""),
            ("dark/index.css", ""),
            ("styles/index.css", ""),
            ("styles/shade.css", ""),
            ("styles/shade/index.css", ""),
            ("styles/dark.css", ""),
            ("styles/dark/package.json", r#"{"style":"./skin.css"}"#),
            ("styles/dark/skin.css", ""),
        ],
        &[],
    );
    for (request, expected) in [
        ("./shade/", Some("styles/shade/index.css")),
        ("./shade/.", Some("styles/shade/index.css")),
        ("shade/.", Some("styles/shade/index.css")),
        ("./shade", Some("styles/shade.css")),
        ("../dark/", Some("dark/index.css")),
        ("./dark/.", Some("styles/dark/skin.css")),
        ("./shade/..", Some("styles/index.css")),
        ("./", Some("styles/index.css")),
        (".", Some("styles/index.css")),
        ("..", Some("index.css")),
        ("./shade//index.css", Some("styles/shade/index.css")),
        ("./shade.css/", None),
        ("../../dark/", None),
        ("/dark/", None),
    ] {
        assert_eq!(
            resolver
                .resolve("styles/entry.css", request)
                .ok()
                .as_deref(),
            expected,
            "{request}"
        );
    }
}

#[test]
fn an_index_file_that_the_extensions_leave_out_comes_after_every_other_path() {
    let mut resolver = resolver_with_files(
        &[
            (
                "app/node_modules/theme/dark/package.json",
                r#"{"style":"../alt"}"#,
            ),
            ("app/node_modules/theme/alt/index.css", ""),
            ("app/node_modules/theme/light/index.css", ""),
            ("app/dark/index.css", ""),
            ("node_modules/theme/dark/index.web.css", ""),
            ("node_modules/dark/index.web.css", ""),
            ("app/named/package.json", r#"{"style":"./sub"}"#),
            ("app/named/sub/index.css", ""),
            ("app/@scope/index.css", ""),
        ],
        &[],
    );
    resolver.settings.extensions = vec![".web.css".into()];
    for (request, expected) in [
        ("theme/dark", "node_modules/theme/dark/index.web.css"),
        ("dark", "node_modules/dark/index.web.css"),
        ("./dark", "app/dark/index.css"),
        ("./named", "app/named/sub/index.css"),
        ("@scope", "app/@scope/index.css"),
        ("theme/light", "app/node_modules/theme/light/index.css"),
    ] {
        assert_eq!(
            resolver.resolve("app/entry.css", request).ok().as_deref(),
            Some(expected),
            "{request}"
        );
    }
}

#[test]
fn a_package_folder_with_the_name_of_a_built_file_reads_its_own_manifest() {
    let resolver = resolver_with_files(
        &[
            ("packages/ui/package.json", r#"{"name":"ui"}"#),
            ("packages/ui/src/theme.css", ""),
            (
                "packages/ui/dist/theme.css/package.json",
                r#"{"style":"./main.css"}"#,
            ),
            ("packages/ui/dist/theme.css/main.css", ""),
        ],
        &[("node_modules/theme.css", "packages/ui/dist/theme.css")],
    );
    assert_eq!(
        resolver.resolve("styles/entry.css", "theme.css").unwrap(),
        "node_modules/theme.css/main.css"
    );
}

#[test]
fn a_package_path_leaves_only_a_lookup_root_that_is_a_folder() {
    let files = [
        ("node_modules/theme/index.css", ""),
        ("index.css", ""),
        ("src/app/index.css", ""),
    ];
    let nearer = [("src/app/node_modules/other/index.css", "")];
    for (nearer, expected) in [(&[][..], "index.css"), (&nearer, "src/app/index.css")] {
        let resolver = resolver_with_files(&[&files, nearer].concat(), &[]);
        assert_eq!(
            resolver
                .resolve("src/app/entry.css", "theme/../../index.css")
                .unwrap(),
            expected
        );
    }
}

#[test]
fn an_aliased_import_is_a_package_import_also_beside_a_folder_of_its_name() {
    let files = [
        ("css/dark/index.css", ""),
        ("node_modules/theme/index.css", ""),
    ];
    let mut resolver = resolver_with_files(&files, &[]);
    assert!(!resolver.package_import("css/base.css", "dark").unwrap());
    resolver
        .settings
        .aliases
        .insert("dark".into(), "theme".into());
    assert!(resolver.package_import("css/base.css", "dark").unwrap());
}
