//! An import beside a linked stylesheet starts from the real path of the stylesheet.

use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::resolution::Resolution;
use crate::resolver::{ImportResolver, SourceResolver};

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
            ("packages/plain.css", ""),
            ("libs/shared/package.json", r#"{"style":"x.css"}"#),
            ("libs/shared/x.css", ""),
            ("packages/both.css", ""),
            ("node_modules/both.css", ""),
            ("node_modules/installed.css", ""),
            ("node_modules/.pnpm/theme@1/node_modules/theme/a.css", ""),
            ("node_modules/.pnpm/theme@1/node_modules/tokens/x.css", ""),
            ("node_modules/.pnpm/theme@1/node_modules/peer/x.css", ""),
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
            (
                "node_modules/peer",
                "node_modules/.pnpm/theme@1/node_modules/peer",
            ),
            ("node_modules/files/entry.css", "shared/entry.css"),
            ("node_modules/plain.css", "packages/plain.css"),
            ("node_modules/shared", "libs/shared"),
            ("packages/shared", "libs/shared"),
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
            "node_modules/theme/a.css",
            "../peer/x.css",
            Some("node_modules/peer/x.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../plain",
            Some("node_modules/plain.css"),
        ),
        (
            "node_modules/ui/entry.css",
            "../shared",
            Some("node_modules/shared/x.css"),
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

/// The base side reads the repository from Git, and the package links from the installation. Here
/// `node_modules/shared` and `packages/shared` link to `libs/shared`.
#[test]
fn a_link_that_a_git_tree_does_not_follow_keeps_the_written_path() {
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let kind = match path.strip_prefix("/repo").ok().and_then(Path::to_str) {
                    Some("packages/shared") => FileKind::Symlink,
                    Some("node_modules/shared/x.css") => FileKind::File,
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
            .answers(&|_, path| {
                let real = match path.strip_prefix("/repo").ok().and_then(Path::to_str) {
                    Some("node_modules/ui/entry.css") => "/repo/packages/ui/entry.css",
                    Some("node_modules/shared") => "/repo/libs/shared",
                    Some("node_modules/shared/x.css") => "/repo/libs/shared/x.css",
                    _ => return Ok(None),
                };
                Ok(Some(real.into()))
            }),
    ));
    let resolver = SourceResolver {
        tree: Arc::new(tree),
        repo_root: "/repo".into(),
        settings: Resolution::default(),
    };
    assert_eq!(
        resolver
            .resolve("node_modules/ui/entry.css", "../shared/x.css")
            .unwrap(),
        "node_modules/shared/x.css"
    );
}
