//! A package manifest gives the stylesheet that esbuild selects from the same bytes.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

#[test]
fn a_manifest_reads_as_esbuild_reads_it() {
    for (manifest, request, expected) in [
        (
            "\u{feff}{\"exports\":{\"./x\":\"./a.css\"}}",
            "theme/x",
            Some("a.css"),
        ),
        ("\u{feff}{\"main\":\"./b.css\"}", "theme", Some("b.css")),
        ("\u{feff}{\"exports\":null}", "theme/x", Some("x/index.css")),
        (r#"{"style":"","main":"./a.css"}"#, "theme", Some("a.css")),
        (r#"{"style":"","main":""}"#, "theme", Some("index.css")),
        (
            r#"{"style":"./","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":".","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":"/","main":"./b.css"}"#,
            "theme",
            Some("index.css"),
        ),
        (
            r#"{"style":"./x/","main":"./b.css"}"#,
            "theme",
            Some("x/index.css"),
        ),
        (
            r#"{"style":"./gone/","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        (
            r#"{"style":"/a.css","main":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"style":"./script/","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        (
            r#"{"style":"./script","main":"./b.css"}"#,
            "theme",
            Some("b.css"),
        ),
        ("{}", "theme/both", Some("both.css")),
        (r#"{"\ud800":1,"style":"./a.css"}"#, "theme", Some("a.css")),
        (
            r#"{"exports":{"./\ud800":"./a.css"}}"#,
            "theme/\u{fffd}\u{fffd}\u{fffd}",
            None,
        ),
        (
            r#"{"style":"./a.css","style":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"style":"","style":"./b.css","main":"./a.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (
            r#"{"exports":"./a.css","exports":"./b.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (r#"{"exports":""}"#, "theme", None),
        (
            r#"{"unused":[1e999,"\ud800"],"style":"./a.css"}"#,
            "theme",
            Some("a.css"),
        ),
        (r#"["./a.css"]"#, "theme", Some("index.css")),
    ] {
        let resolver = resolver_with_files(
            &[
                ("node_modules/theme/package.json", manifest),
                ("node_modules/theme/a.css", ""),
                ("node_modules/theme/b.css", ""),
                ("node_modules/theme/x/index.css", ""),
                ("node_modules/theme/script.js", ""),
                ("node_modules/theme/both.tsx", ""),
                ("node_modules/theme/both.css", ""),
                ("node_modules/theme/index.css", ""),
            ],
            &[],
        );
        assert_eq!(
            resolver.resolve("styles/entry.css", request).ok(),
            expected.map(|file| format!("node_modules/theme/{file}")),
            "{manifest} {request}"
        );
    }
}

#[test]
fn a_folder_reads_its_index_file_with_the_configured_extensions() {
    let files = [
        ("node_modules/theme/web.css", ""),
        ("node_modules/theme/index.css", ""),
        ("node_modules/theme/both/index.web.css", ""),
        ("node_modules/theme/both/index.css", ""),
        ("node_modules/theme/only/index.web.css", ""),
        ("node_modules/theme/script.min.js", ""),
        ("node_modules/theme/own/index.web.css", ""),
        ("node_modules/theme/own/index.css", ""),
        (
            "node_modules/theme/own/package.json",
            r#"{"style":"./\ud800/../index.css"}"#,
        ),
    ];
    for (extensions, manifest, request, expected) in [
        (
            vec![".web.css", ".css"],
            r#"{"exports":"./only"}"#,
            "theme",
            None,
        ),
        (
            vec![".web.css", ".css"],
            r#"{"exports":{"./prefix/":"./"}}"#,
            "theme/prefix/both",
            Some("both/index.web.css"),
        ),
        (
            vec![".web.css", ".css"],
            r#"{"exports":{"./prefix/":"./"}}"#,
            "theme/prefix/own",
            Some("own/index.css"),
        ),
        (
            vec![".web.css", ".css"],
            r#"{"exports":{"./prefix/":"./absent/%2e%2e/"}}"#,
            "theme/prefix/own",
            Some("own/index.css"),
        ),
        (
            vec![".web.css", ".css"],
            r#"{"exports":{"./x/":{"import":"./both","style":"./both/index.css"}}}"#,
            "theme/x/",
            Some("both/index.css"),
        ),
        (
            vec![".web.css"],
            r#"{"style":"./","main":"./web.css"}"#,
            "theme",
            Some("web.css"),
        ),
        (vec![".web.css"], "{}", "theme", Some("index.css")),
        (
            vec![".web.css", ".css"],
            "{}",
            "theme/both",
            Some("both/index.web.css"),
        ),
        (vec![".css"], "{}", "theme/both", Some("both/index.css")),
        (
            vec![".min.js", ".css"],
            r#"{"style":"./script","main":"./web.css"}"#,
            "theme",
            Some("web.css"),
        ),
    ] {
        let manifest = [("node_modules/theme/package.json", manifest)];
        let mut resolver = resolver_with_files(&[&manifest[..], &files[..]].concat(), &[]);
        resolver.settings.extensions = extensions.iter().map(ToString::to_string).collect();
        assert_eq!(
            resolver.resolve("styles/entry.css", request).ok(),
            expected.map(|file| format!("node_modules/theme/{file}")),
            "{extensions:?} {request}"
        );
    }
}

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
        ],
        &[],
    );
    resolver.settings.extensions = vec![".web.css".into()];
    for (request, expected) in [
        ("theme/dark", "node_modules/theme/dark/index.web.css"),
        ("dark", "node_modules/dark/index.web.css"),
        ("./dark", "app/dark/index.css"),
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
