//! An import of the package that holds the stylesheet reads the exports of that package.

use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::resolution::Resolution;
use crate::resolver::{ImportResolver, SourceResolver};

use super::resolver_with_files;

const UI: &str = r#"{"name":"ui","exports":{"./x":"./src/x.css","./gone":"./gone.css"}}"#;

#[test]
fn an_import_of_the_own_package_reads_only_the_nearest_manifest() {
    let mut resolver = resolver_with_files(
        &[
            ("package.json", UI),
            ("src/entry.css", ""),
            ("src/x.css", ""),
            (
                "src/unnamed/package.json",
                r#"{"exports":{"./x":"./x.css"}}"#,
            ),
            ("src/unnamed/entry.css", ""),
            ("src/unnamed/x.css", ""),
            ("src/closed/entry.css", ""),
            ("src/closed/package.json", r#"{"name":"ui"}"#),
            ("src/invalid/entry.css", ""),
            ("src/invalid/package.json", "{"),
            ("src/folder/entry.css", ""),
            ("src/folder/package.json/note.txt", ""),
            (
                "src/kit/package.json",
                r#"{"name":"@s/kit","exports":"./kit.css"}"#,
            ),
            ("src/kit/entry.css", ""),
            ("src/kit/kit.css", ""),
            (
                "node_modules/ui/package.json",
                r#"{"exports":{"./*":"./*.css"}}"#,
            ),
            ("node_modules/ui/x.css", ""),
            ("node_modules/ui/gone.css", ""),
            ("node_modules/ui/other.css", ""),
            (
                "node_modules/theme/package.json",
                r#"{"name":"theme","exports":{"./x":"./x.css"}}"#,
            ),
            ("node_modules/theme/x.css", ""),
            ("node_modules/theme/deep/entry.css", ""),
            (
                "packages/web/package.json",
                r#"{"name":"theme","exports":{".":"./index.css","./x":"./web.css"}}"#,
            ),
            ("packages/web/entry.css", ""),
            ("packages/web/index.css", ""),
            ("packages/web/web.css", ""),
            ("packages/web/styles/entry.css", ""),
        ],
        &[("src/linked", "packages/web/styles")],
    );
    resolver.settings.config_directory = "packages/web".into();
    resolver.settings.aliases = [("alias".into(), "theme".into())].into();
    for (importer, request, expected) in [
        ("src/entry.css", "ui/x", Some("src/x.css")),
        ("src/folder/entry.css", "ui/x", Some("src/x.css")),
        ("src/entry.css", "ui/gone", None),
        ("src/entry.css", "ui/other", None),
        ("src/entry.css", "ui", None),
        (
            "src/unnamed/entry.css",
            "ui/x",
            Some("node_modules/ui/x.css"),
        ),
        (
            "src/closed/entry.css",
            "ui/x",
            Some("node_modules/ui/x.css"),
        ),
        (
            "src/invalid/entry.css",
            "ui/x",
            Some("node_modules/ui/x.css"),
        ),
        ("src/kit/entry.css", "@s/kit", Some("src/kit/kit.css")),
        ("src/entry.css", "theme/x", Some("node_modules/theme/x.css")),
        ("src/entry.css", "alias/x", Some("packages/web/web.css")),
        ("src/entry.css", "alias/", Some("packages/web/index.css")),
        ("packages/web/entry.css", "theme/", None),
        (
            "src/linked/entry.css",
            "theme/x",
            Some("packages/web/web.css"),
        ),
        (
            "node_modules/theme/deep/entry.css",
            "theme/x",
            Some("node_modules/theme/x.css"),
        ),
    ] {
        assert_eq!(
            resolver.resolve(importer, request).ok().as_deref(),
            expected,
            "{request} in {importer}"
        );
    }
    assert!(resolver.package_import("src/entry.css", "ui/x").unwrap());
}

#[test]
fn an_alias_with_an_end_slash_reads_a_folder_export_before_the_root_export() {
    let mut resolver = resolver_with_files(
        &[
            (
                "package.json",
                r#"{"name":"theme","exports":{"./":"./theme.css",".":"./own.css"}}"#,
            ),
            ("theme.css", ""),
            ("own.css", ""),
        ],
        &[],
    );
    resolver.settings.aliases = [("alias".into(), "theme".into())].into();
    for (request, expected) in [("alias/", "theme.css"), ("alias", "own.css")] {
        assert_eq!(
            resolver.resolve("src/entry.css", request).unwrap(),
            expected
        );
    }
}

/// esbuild can find the installed file through a mapping that Mokly does not read.
#[test]
fn an_installed_file_wins_when_a_configuration_can_map_the_import() {
    for (file, text, installed) in [
        (
            "src/tsconfig.json",
            r#"{"compilerOptions":{"paths":{}}}"#,
            true,
        ),
        (
            "tsconfig.json",
            "{ /* c */ \"compilerOptions\":{\"baseUrl\":\".\",},}",
            true,
        ),
        ("jsconfig.json", r#"{"extends":"./base.json"}"#, true),
        ("tsconfig.json", "{", true),
        (
            "tsconfig.json",
            r#"{"compilerOptions":{"strict":true}}"#,
            false,
        ),
        (
            "node_modules/tsconfig.json",
            r#"{"extends":"./base.json"}"#,
            false,
        ),
    ] {
        let resolver = resolver_with_files(
            &[
                (
                    "package.json",
                    r#"{"name":"ui","exports":{"./x":"./src/x.css","./y":"./src/y.css"}}"#,
                ),
                (file, text),
                ("src/entry.css", ""),
                ("src/x.css", ""),
                ("src/y.css", ""),
                ("node_modules/ui/x.css", ""),
            ],
            &[],
        );
        let own = resolver.resolve("src/entry.css", "ui/x").unwrap();
        let expected = ["src/x.css", "node_modules/ui/x.css"][usize::from(installed)];
        assert_eq!(own, expected, "{file}: {text}");
        let absent = resolver.resolve("src/entry.css", "ui/y").ok();
        assert_eq!(absent.as_deref(), Some("src/y.css"), "{file}: {text}");
    }
}

/// A side names the files of a dependency root by the root, not by the folder that holds it.
#[test]
fn a_stylesheet_in_a_dependency_root_reads_the_manifests_above_its_real_folder() {
    let mut resolver = resolver_with_files(
        &[
            ("package.json", UI),
            ("src/x.css", ""),
            (
                "apps/web/package.json",
                r#"{"name":"ui","exports":{"./x":"./web.css"}}"#,
            ),
            ("apps/web/web.css", ""),
            ("node_modules/bare/entry.css", ""),
            ("node_modules/.mokly-roots/1/bare/entry.css", ""),
        ],
        &[],
    );
    resolver.settings.dependency_roots =
        vec!["node_modules".into(), "node_modules/.mokly-roots/1".into()];
    resolver.settings.dependency_aliases = [
        ("apps/web/node_modules".into(), "node_modules".into()),
        ("node_modules".into(), "node_modules".into()),
    ]
    .into();
    for (folder, expected) in [
        (Some("node_modules"), Some("src/x.css")),
        (Some("apps/web/node_modules"), Some("apps/web/web.css")),
        (None, None),
    ] {
        resolver.settings.dependency_folders = folder
            .map(|folder| ("node_modules".into(), folder.into()))
            .into_iter()
            .collect();
        assert_eq!(
            resolver
                .resolve("node_modules/bare/entry.css", "ui/x")
                .ok()
                .as_deref(),
            expected,
            "{folder:?}"
        );
        let outside = "node_modules/.mokly-roots/1/bare/entry.css";
        assert!(resolver.resolve(outside, "ui/x").is_err());
    }
}

#[test]
fn a_linked_stylesheet_reads_only_the_manifests_above_its_real_path() {
    let resolver = resolver_with_files(
        &[
            (
                "packages/web/package.json",
                r#"{"name":"ui","exports":{"./x":"./web.css"}}"#,
            ),
            ("packages/web/web.css", ""),
            ("packages/web/styles/entry.css", ""),
            ("node_modules/ui/x.css", ""),
        ],
        &[("src/linked", "packages/web/styles")],
    );
    assert_eq!(
        resolver.resolve("src/linked/entry.css", "ui/x").unwrap(),
        "packages/web/web.css"
    );
}

/// A Git tree gives a link without its target.
#[test]
fn a_linked_manifest_hides_the_manifests_above_it() {
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let kind = match path.strip_prefix("/repo").ok().and_then(Path::to_str) {
                    Some("app/package.json") => FileKind::Symlink,
                    Some("package.json" | "x.css" | "node_modules/ui/x.css") => FileKind::File,
                    _ => return Ok(None),
                };
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: kind,
                    kind,
                }))
            }),
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(path.into()))),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(if path == Path::new("/repo/package.json") {
                    br#"{"name":"ui","exports":{"./x.css":"./x.css"}}"#.to_vec()
                } else {
                    Vec::new()
                })
            }),
    ));
    let resolver = SourceResolver {
        tree: Arc::new(tree),
        repo_root: "/repo".into(),
        settings: Resolution::default(),
    };
    for (importer, expected) in [
        ("app/entry.css", "node_modules/ui/x.css"),
        ("entry.css", "x.css"),
    ] {
        assert_eq!(resolver.resolve(importer, "ui/x.css").unwrap(), expected);
    }
}
