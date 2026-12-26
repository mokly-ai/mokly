//! An import beside a linked stylesheet starts from the real path of the stylesheet.

use crate::resolver::ImportResolver;

use super::resolver_with_files;

#[test]
fn an_import_that_leaves_a_linked_folder_starts_from_its_real_path() {
    let resolver = resolver_with_files(
        &[
            ("packages/ui/entry.css", ""),
            ("packages/ui/x.css", ""),
            ("packages/ui/styles/entry.css", ""),
            ("packages/kit/x.css", ""),
            ("packages/kit/package.json", r#"{"style":"x.css"}"#),
            ("packages/base.css", ""),
            ("packages/both.css", ""),
            ("node_modules/both.css", ""),
            ("node_modules/installed.css", ""),
            ("node_modules/.pnpm/theme@1/node_modules/theme/a.css", ""),
            ("node_modules/.pnpm/theme@1/node_modules/tokens/x.css", ""),
            ("node_modules/tokens/x.css", ""),
            ("shared/entry.css", ""),
            ("shared/x.css", ""),
            ("node_modules/files/x.css", ""),
        ],
        &[
            ("node_modules/ui", "packages/ui"),
            ("node_modules/kit", "packages/kit"),
            (
                "node_modules/theme",
                "node_modules/.pnpm/theme@1/node_modules/theme",
            ),
            ("node_modules/files/entry.css", "shared/entry.css"),
        ],
    );
    for (importer, request, expected) in [
        (
            "node_modules/ui/entry.css",
            "../base.css",
            Some("packages/base.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../both",
            Some("packages/both.css"),
        ),
        (
            "node_modules/ui/styles/entry.css",
            "../../both.css",
            Some("packages/both.css"),
        ),
        ("node_modules/ui/entry.css", "../installed.css", None),
        (
            "node_modules/theme/a.css",
            "../tokens/x.css",
            Some("node_modules/.pnpm/theme@1/node_modules/tokens/x.css"),
        ),
        (
            "node_modules/files/entry.css",
            "./x.css",
            Some("shared/x.css"),
        ),
        // The written name stays when it reaches the same file.
        (
            "node_modules/ui/entry.css",
            "./x.css",
            Some("node_modules/ui/x.css"),
        ),
        (
            "node_modules/ui/styles/entry.css",
            "../x.css",
            Some("node_modules/ui/x.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../kit/x.css",
            Some("node_modules/kit/x.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../kit",
            Some("node_modules/kit/x.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../../packages/ui/x.css",
            Some("packages/ui/x.css"),
        ),
    ] {
        assert_eq!(
            resolver.resolve(importer, request).ok().as_deref(),
            expected,
            "{request} in {importer}"
        );
    }
}
