//! A package import of a linked stylesheet looks above the real path of the stylesheet.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

const STORE: &str = "node_modules/.pnpm/theme@1/node_modules";

#[test]
fn a_linked_package_imports_the_packages_above_its_real_path() {
    let version = |name: &str| format!(r#"{{"name":"{name}","version":"1.0.0"}}"#);
    let (skin, paint, wide) = (version("skin"), version("@s/paint"), version("wide"));
    let store = |file: &str| format!("{STORE}/{file}");
    let files = [
        ("packages/ui/entry.css".into(), ""),
        ("packages/node_modules/outer/x.css".into(), ""),
        ("node_modules/outer/x.css".into(), ""),
        ("packages/kit/x.css".into(), ""),
        ("node_modules/.mokly-roots/1/late/x.css".into(), ""),
        (store("theme/entry.css"), ""),
        (
            store("tokens/package.json"),
            r#"{"name":"tokens","version":"1.0.0"}"#,
        ),
        (store("tokens/x.css"), ""),
        (
            "node_modules/tokens/package.json".into(),
            r#"{"name":"tokens","version":"2.0.0"}"#,
        ),
        ("node_modules/tokens/x.css".into(), ""),
        (store("peer/x.css"), ""),
        (store("skin/package.json"), &*skin),
        (store("skin/x.css"), ""),
        ("node_modules/skin/package.json".into(), &*skin),
        ("node_modules/skin/x.css".into(), ""),
        ("packages/node_modules/skin/package.json".into(), &*skin),
        ("packages/node_modules/skin/x.css".into(), ""),
        (store("@s/paint/package.json"), &*paint),
        (store("@s/paint/x.css"), ""),
        ("node_modules/@s/paint/package.json".into(), &*paint),
        ("node_modules/@s/paint/x.css".into(), ""),
        (store("wide/package.json"), &*wide),
        (store("wide/x.css"), ""),
        (
            "node_modules/.mokly-roots/1/wide/package.json".into(),
            &*wide,
        ),
        ("node_modules/.mokly-roots/1/wide/x.css".into(), ""),
        (store("wide/edited.css"), ".published {}"),
        (
            "node_modules/.mokly-roots/1/wide/edited.css".into(),
            ".edited {}",
        ),
        (store("only/x.css"), ""),
    ];
    let files: Vec<(&str, &str)> = files
        .iter()
        .map(|(path, text)| (path.as_str(), *text))
        .collect();
    let resolver = resolver_with_files(
        &files,
        &[
            ("node_modules/ui", "packages/ui"),
            ("node_modules/kit", "packages/kit"),
            ("node_modules/theme", &store("theme")),
            ("node_modules/peer", &store("peer")),
            (&store("ui"), "packages/ui"),
        ],
    );
    for (importer, request, expected) in [
        (
            "ui",
            "outer/x.css",
            "packages/node_modules/outer/x.css".into(),
        ),
        (
            "ui",
            "late/x.css",
            "node_modules/.mokly-roots/1/late/x.css".into(),
        ),
        ("theme", "tokens/x.css", store("tokens/x.css")),
        // The written name stays when it reaches the same file.
        ("ui", "kit/x.css", "node_modules/kit/x.css".into()),
        ("theme", "peer/x.css", "node_modules/peer/x.css".into()),
        // No asset route can name the store, so an equal copy of the same version stays.
        ("theme", "skin/x.css", "node_modules/skin/x.css".into()),
        ("theme", "../skin/x.css", store("skin/x.css")),
        (
            "theme",
            "@s/paint/x.css",
            "node_modules/@s/paint/x.css".into(),
        ),
        (
            "ui",
            "skin/x.css",
            "packages/node_modules/skin/x.css".into(),
        ),
        (
            "theme",
            "wide/x.css",
            "node_modules/.mokly-roots/1/wide/x.css".into(),
        ),
        ("theme", "wide/edited.css", store("wide/edited.css")),
        // Nothing above the real path gives the package, so the one of the written path stays.
        (
            ".pnpm/theme@1/node_modules/ui",
            "only/x.css",
            store("only/x.css"),
        ),
    ] {
        let importer = format!("node_modules/{importer}/entry.css");
        assert_eq!(
            resolver.resolve(&importer, request).ok(),
            Some(expected),
            "{request} in {importer}"
        );
    }
}

/// Mokly does not read the mapping, so another copy never replaces the package itself.
#[test]
fn a_package_with_a_mapping_imports_its_own_name_from_the_written_path() {
    let resolver = resolver_with_files(
        &[
            (
                "packages/ui/package.json",
                r#"{"name":"ui","exports":{"./*":"./*"}}"#,
            ),
            (
                "packages/ui/tsconfig.json",
                r#"{"compilerOptions":{"baseUrl":"."}}"#,
            ),
            ("packages/ui/entry.css", ""),
            ("packages/ui/x.css", ""),
            ("packages/node_modules/ui/x.css", ""),
        ],
        &[("node_modules/ui", "packages/ui")],
    );
    let file = resolver.resolve("node_modules/ui/entry.css", "ui/x.css");
    assert_eq!(file.ok().as_deref(), Some("node_modules/ui/x.css"));
}
