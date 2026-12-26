//! The files of a good PostCSS result that a later step rejects.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_sidecar::results::{Css, Dependency, DependencyKind};

use super::names;

#[test]
fn a_good_result_names_its_repository_files_and_directories_but_no_output_of_a_plugin() {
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
        names(&result, "app/view.css", Path::new("/repo"), &|path| {
            path == Path::new("/repo/rules/read.txt")
        }),
        BTreeSet::from([
            "plugins/gone.ts".into(),
            "postcss.mjs".into(),
            "rules/new".into(),
            "rules/read.txt".into(),
            "rules/reported.txt".into(),
        ])
    );
}
