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
            ("src/x.css", ""),
            (
                "src/unnamed/package.json",
                r#"{"exports":{"./x":"./x.css"}}"#,
            ),
            ("src/unnamed/x.css", ""),
            ("src/closed/package.json", r#"{"name":"ui"}"#),
            ("src/invalid/package.json", "{"),
            ("src/folder/package.json/note.txt", ""),
            (
                "src/kit/package.json",
                r#"{"name":"@s/kit","exports":"./kit.css"}"#,
            ),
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
                r#"{"name":"theme","exports":{"./x":"./web.css"}}"#,
            ),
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
fn a_nested_dependency_root_reads_the_manifest_of_its_authored_package() {
    let mut resolver = resolver_with_files(
        &[
            ("package.json", UI),
            ("src/x.css", ""),
            (
                "packages/web/package.json",
                r#"{"name":"web","exports":{"./x":"./web.css"}}"#,
            ),
            ("packages/web/web.css", ""),
            ("node_modules/.mokly-roots/1/bare/entry.css", ""),
            ("node_modules/.mokly-roots/2/bare/entry.css", ""),
        ],
        &[],
    );
    resolver.settings.dependency_aliases = [(
        "packages/web/node_modules".into(),
        "node_modules/.mokly-roots/1".into(),
    )]
    .into();
    for (importer, request, expected) in [
        (
            "node_modules/.mokly-roots/1/bare/entry.css",
            "web/x",
            Some("packages/web/web.css"),
        ),
        ("node_modules/.mokly-roots/2/bare/entry.css", "ui/x", None),
    ] {
        assert_eq!(
            resolver.resolve(importer, request).ok().as_deref(),
            expected,
            "{request} in {importer}"
        );
    }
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
