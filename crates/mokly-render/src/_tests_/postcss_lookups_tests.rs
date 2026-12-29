//! The files of a good PostCSS result that a later step rejects.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;

use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_sidecar::results::{Css, Dependency, DependencyKind};

use super::{RootLookups, names};
use crate::postcss_cache::CssRecord;

#[test]
fn a_good_result_names_its_repository_files_and_directories() {
    let dependency = |kind, path: &str| Dependency {
        source: None,
        kind,
        path: path.into(),
        plugin: None,
        glob: None,
    };
    let read = |path: &str| Read::WholeFile {
        path: path.into(),
        digest: String::new(),
        identity: None,
    };
    let result = Css {
        text: String::new(),
        dependencies: vec![
            dependency(DependencyKind::File, "../rules/reported.txt"),
            dependency(DependencyKind::Directory, "/repo/rules/new"),
            dependency(DependencyKind::File, "/repo/node_modules/theme/index.js"),
            dependency(DependencyKind::File, "/other/file.txt"),
        ],
        read_evidence: Evidence {
            reads: vec![
                read("/repo/rules/read.txt"),
                read("/repo/cache/written.txt"),
                read("/repo/rules/reported.txt"),
            ],
            modules: vec!["/repo/postcss.mjs".into()],
            absent: vec!["/repo/plugins/gone.ts".into()],
            ..Evidence::default()
        },
        unmapped_dependency_directories: None,
    };
    assert_eq!(
        names(
            &CssRecord::from(result).evidence,
            "app/view.css",
            Path::new("/repo")
        ),
        BTreeSet::from([
            "cache/written.txt".into(),
            "plugins/gone.ts".into(),
            "postcss.mjs".into(),
            "rules/new".into(),
            "rules/read.txt".into(),
            "rules/reported.txt".into(),
        ])
    );
}

/// A file can have such a name on Unix. Another name has no file, so it would look deleted.
#[cfg(unix)]
#[test]
fn a_name_with_a_backslash_stays_one_name() {
    let result = Css {
        text: String::new(),
        dependencies: Vec::new(),
        read_evidence: Evidence {
            absent: vec!["/repo/fixtures/rules\\flag.txt".into()],
            ..Evidence::default()
        },
        unmapped_dependency_directories: None,
    };
    assert_eq!(
        names(
            &CssRecord::from(result).evidence,
            "app/view.css",
            Path::new("/repo")
        ),
        BTreeSet::from(["fixtures/rules\\flag.txt".into()])
    );
}

/// The evidence of one context repeats in each of its results, so it must not add up.
#[test]
fn a_root_releases_the_evidence_that_is_larger_than_its_limit() {
    let evidence = ["one", "two"].map(|name| {
        let result = Css {
            text: String::new(),
            dependencies: Vec::new(),
            read_evidence: Evidence {
                absent: vec![format!("/repo/rules/{name}.txt")],
                ..Evidence::default()
            },
            unmapped_dependency_directories: None,
        };
        CssRecord::from(result).evidence
    });
    let size = evidence[0].retained_bytes;
    let root = Path::new("/repo");
    for (limit, holders) in [(2 * size, 2), (2 * size - 1, 1)] {
        let lookups = RootLookups::new(limit);
        for (key, evidence) in ["one", "two"].into_iter().zip(&evidence) {
            assert_eq!(evidence.retained_bytes, size);
            lookups.good(key, "app/view.css", evidence, root);
        }
        let held = evidence.each_ref().map(Arc::strong_count);
        assert_eq!(held, [holders; 2]);
        let files = ["one", "two"].map(|name| format!("rules/{name}.txt"));
        assert_eq!(lookups.files(root), BTreeSet::from(files));
    }
}
