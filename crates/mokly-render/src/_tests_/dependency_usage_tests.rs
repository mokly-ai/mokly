//! Only actual ancestor module and stylesheet reads constrain the base install.

use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig};
use mokly_catalogue::storybook_roots::{
    self, StorybookEntry, StorybookReaderMock, StorybookStories,
};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::dependency_usage::{DependencyUsage, UsedDependencies, UsedDirectories};
use crate::runtime::Runtime;

/// A configuration whose root takes its directory from a `main.*` that used `directories`.
fn discovered(directories: &[&str]) -> ResolvedConfig {
    let mut config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: vec![ResolvedRoot {
            input: RootConfig {
                dir: String::new(),
                files: None,
                path: None,
                transparent: None,
            },
            directory: "/repo".into(),
            identity: "/repo".into(),
            storybook: Default::default(),
        }],
    };
    let tree = Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    kind: FileKind::Directory,
                    lexical_kind: FileKind::Directory,
                }))
            }),
    );
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_))
            .returns(Ok(StorybookStories {
                main: ".storybook/main.ts".into(),
                entries: vec![StorybookEntry {
                    directory: "stories".into(),
                    files: "*.stories.tsx".into(),
                    ..Default::default()
                }],
                inputs: Default::default(),
                dependency_directories: directories.iter().map(|&name| name.into()).collect(),
            })),
    );
    storybook_roots::expand(&mut config, &tree, &reader).unwrap();
    config
}

#[test]
fn unused_and_explicit_roots_do_not_become_ancestor_requirements() {
    let usage: &dyn DependencyUsage = &UsedDependencies::default();
    let aliases = [
        ("app/node_modules".into(), "node_modules".into()),
        ("node_modules".into(), "node_modules/.mokly-roots/1".into()),
    ]
    .into();
    usage.record(&aliases, "app/entry.ts");
    usage.record(&aliases, "node_modules/.mokly-roots/2/explicit/skin.css");
    assert!(usage.directories().is_empty());
    usage.record(&aliases, "node_modules/theme/index.js");
    usage.record(&aliases, "node_modules/theme/skin.css");
    assert_eq!(usage.directories(), ["app/node_modules"]);
    usage.record(&aliases, "node_modules/.mokly-roots/1/pkg/skin.css");
    assert_eq!(usage.directories(), ["app/node_modules", "node_modules"]);
}

#[test]
fn canonical_duplicates_keep_the_nearest_ancestor() {
    let usage: &dyn DependencyUsage = &UsedDependencies::default();
    let aliases = [
        ("app/node_modules".into(), "node_modules".into()),
        ("node_modules".into(), "node_modules".into()),
    ]
    .into();
    usage.record(&aliases, "node_modules/theme/index.js");
    assert_eq!(usage.directories(), ["app/node_modules"]);
}

#[test]
fn a_repository_named_dependency_records_its_importer_directory() {
    let usage: &dyn DependencyUsage = &UsedDependencies::default();
    usage.record(
        &Default::default(),
        "packages/ui/node_modules/theme/index.js",
    );
    assert_eq!(usage.directories(), ["packages/ui/node_modules"]);
    assert!(usage.unmapped_directories().is_empty());
}

#[test]
fn a_configuration_uses_the_discovery_directories_of_no_other_one() {
    let runtime = Runtime::new(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    );
    for directory in ["packages/ui/node_modules", "/store/node_modules"] {
        runtime.dependency_usage.unmapped(directory);
    }
    let used = |directories: &[&str]| {
        let UsedDirectories {
            directories,
            unmapped,
        } = runtime.used_directories(&discovered(directories));
        (directories, unmapped)
    };
    let names = |names: &[&str]| {
        names
            .iter()
            .map(|&name| name.to_owned())
            .collect::<Vec<_>>()
    };
    assert_eq!(
        used(&[
            "packages/ui/node_modules",
            "docs/node_modules",
            "/a/node_modules"
        ]),
        (
            names(&["docs/node_modules", "packages/ui/node_modules"]),
            names(&["/a/node_modules", "/store/node_modules"]),
        )
    );
    assert_eq!(
        used(&[]),
        (
            names(&["packages/ui/node_modules"]),
            names(&["/store/node_modules"]),
        )
    );
}
