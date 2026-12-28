//! Tracked dependency bytes and installed lookup metadata keep separate source boundaries.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_compare::cache_types::Lease;
use mokly_compare::dependency_types::{Resolved, Tier};
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::dependency_usage::DependencyUsageMock;
use crate::input_stamp::InputStamp;
use crate::side::{BaseSide, SideInputs};
use crate::source_paths::INSTALLED_INPUT_PREFIX;
use crate::sources::SideTree;

fn aliases() -> BTreeMap<String, String> {
    BTreeMap::from([
        ("app/node_modules".into(), "node_modules".into()),
        ("node_modules".into(), "node_modules/.mokly-roots/1".into()),
    ])
}

fn tree(sources: Unimock, dependencies: Unimock, usage: Unimock) -> SideTree {
    SideTree {
        _base: Some(Arc::new(BaseSide {
            working_root: "/repo".into(),
            sources: Arc::new(Lease {
                directory: "/base".into(),
                guard: Box::new(Unimock::new(())),
            }),
            dependencies: Resolved {
                tier: Tier::Working,
                node_modules: "/deps/node_modules".into(),
                module_resolution: Default::default(),
                warning: None,
                lease: None,
                repository_roots: vec![],
            },
            cache_namespace: None,
            identity: "base".into(),
        })),
        sources: Arc::new(sources),
        dependencies: Arc::new(dependencies),
        usage: Arc::new(usage),
        aliases: aliases(),
        root: "/repo".into(),
        dependency_roots: vec!["/deps/app/node_modules".into(), "/deps/node_modules".into()],
        repository_roots: vec![],
        pinned: true,
    }
}

fn node(path: &Path, kind: FileKind) -> Node {
    Node {
        identity: path.into(),
        lexical_kind: kind,
        kind,
    }
}

#[test]
fn every_read_uses_the_tracked_source_behind_a_selected_dependency_alias() {
    let mock = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                assert!(
                    [
                        Path::new("/repo/node_modules/theme/skin.css"),
                        Path::new("/repo/node_modules/theme")
                    ]
                    .contains(&path)
                );
                Ok(Some(node(
                    path,
                    if path.extension().is_some() {
                        FileKind::File
                    } else {
                        FileKind::Directory
                    },
                )))
            })
            .n_times(7),
        SourceTreeMock::read
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme/skin.css")))
            .returns(Ok(b"base".to_vec())),
        SourceTreeMock::read_public
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme/skin.css")))
            .returns(Ok(b"public".to_vec())),
        SourceTreeMock::read_shared
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme/skin.css")))
            .returns(Ok(Arc::<[u8]>::from(b"shared".as_slice()))),
        SourceTreeMock::digest
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme/skin.css")))
            .returns(Ok("base digest".into())),
        SourceTreeMock::prefetch
            .next_call(matching!((paths) if paths == &[PathBuf::from("/repo/node_modules/theme/skin.css")]))
            .returns(Ok(())),
        SourceTreeMock::children
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme")))
            .returns(Ok(vec![])),
    ));
    let usage = Unimock::new(
        DependencyUsageMock::record
            .each_call(matching!(_, "node_modules/.mokly-roots/1/theme/skin.css"))
            .returns(())
            .n_times(4),
    );
    let tree: &dyn SourceTree = &tree(mock, Unimock::new(()), usage);
    let logical = Path::new("/repo/node_modules/.mokly-roots/1/theme/skin.css");
    assert_eq!(tree.project(logical).unwrap().unwrap().identity, logical);
    assert_eq!(tree.read(logical).unwrap(), b"base");
    assert_eq!(tree.read_public(logical).unwrap(), b"public");
    assert_eq!(tree.read_shared(logical).unwrap().as_ref(), b"shared");
    assert_eq!(tree.digest(logical).unwrap(), "base digest");
    tree.prefetch(&[logical.into()]).unwrap();
    assert!(
        tree.children(Path::new("/repo/node_modules/.mokly-roots/1/theme"))
            .unwrap()
            .is_empty()
    );
}

#[test]
fn installation_membership_is_not_shadowed_by_a_tracked_source_directory() {
    let dependencies = Unimock::new((
        SourceTreeMock::project
            .next_call(matching!((path) if *path == Path::new("/deps/src/node_modules")))
            .returns(Ok(Some(node(
                Path::new("/deps/src/node_modules"),
                FileKind::Directory,
            )))),
        SourceTreeMock::children
            .next_call(matching!((path) if *path == Path::new("/deps/src/node_modules")))
            .returns(Ok(vec![Child {
                name: "new-package.js".into(),
                kind: FileKind::File,
            }])),
    ));
    let tree: &dyn SourceTree = &tree(Unimock::new(()), dependencies, Unimock::new(()));
    let path = PathBuf::from("/repo").join(format!("{INSTALLED_INPUT_PREFIX}src/node_modules"));
    assert_eq!(tree.children(&path).unwrap()[0].name, "new-package.js");
}

/// The app's installation and the repository's tracked `node_modules` each hold the same
/// package path, so each file keeps the logical prefix of its own dependency root.
#[test]
fn a_tracked_dependency_and_an_installed_one_have_two_physical_paths() {
    let sources = Unimock::new(SourceTreeMock::project.each_call(matching!(_)).answers(
        &|_, path| {
            let tracked = path == Path::new("/repo/node_modules/theme/skin.css");
            Ok(tracked.then(|| node(path, FileKind::File)))
        },
    ));
    let dependencies = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(node(path, FileKind::File)))),
        SourceTreeMock::link
            .each_call(matching!(_))
            .answers(&|_, _| Ok(None)),
    ));
    let tree: &dyn SourceTree = &tree(sources, dependencies, Unimock::new(()));
    for logical in [
        "/repo/node_modules/theme/skin.css",
        "/repo/node_modules/.mokly-roots/1/theme/skin.css",
    ] {
        assert_eq!(
            tree.physical(Path::new(logical)).unwrap().as_deref(),
            Some(Path::new(logical))
        );
    }
}

/// Git tracks the store file but not the links to it. So the store name reads the tracked
/// copy, and both links read the installed copy at the same path.
#[test]
fn an_installed_copy_of_a_tracked_file_has_its_own_physical_path() {
    const STORE: &str = "node_modules/.store/theme/skin.css";
    let sources = Unimock::new(SourceTreeMock::project.each_call(matching!(_)).answers(
        &|_, path| {
            let tracked = path == Path::new("/repo/app").join(STORE);
            Ok(tracked.then(|| node(path, FileKind::File)))
        },
    ));
    let dependencies = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let link = path.starts_with("/deps/app/node_modules/theme")
                    || path.starts_with("/deps/app/node_modules/alias");
                let real = Path::new("/deps/app").join(STORE);
                Ok(Some(node(if link { &real } else { path }, FileKind::File)))
            }),
        SourceTreeMock::link
            .each_call(matching!(_))
            .answers(&|_, path| {
                let link = path.ends_with("node_modules/theme") || path.ends_with("alias");
                Ok(link.then(|| ".store/theme".into()))
            }),
    ));
    let tree: &dyn SourceTree = &tree(sources, dependencies, Unimock::new(()));
    let physical = |path: &str| tree.physical(&Path::new("/repo").join(path)).unwrap();
    let installed = physical("node_modules/theme/skin.css");
    assert_eq!(physical("node_modules/alias/skin.css"), installed);
    assert_eq!(physical(STORE), Some(Path::new("/repo").join(STORE)));
    assert_ne!(physical(STORE), installed);
}

#[test]
fn postcss_source_paths_use_the_extracted_tracked_file() {
    let source = Unimock::new(
        SourceTreeMock::project
            .next_call(matching!((path) if *path == Path::new("/repo/node_modules/theme/skin.css")))
            .returns(Ok(Some(node(
                Path::new("/repo/node_modules/theme/skin.css"),
                FileKind::File,
            )))),
    );
    let side = SideInputs {
        source_root: "/base".into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
        configuration_directory: "app".into(),
        context: "base".into(),
        dependency_aliases: aliases(),
        vite_inputs: None,
        dependency_roots: vec!["/deps/app/node_modules".into(), "/deps/node_modules".into()],
    };
    assert_eq!(
        side.physical_source(
            "node_modules/.mokly-roots/1/theme/skin.css",
            &source,
            Path::new("/repo")
        )
        .unwrap(),
        Path::new("/base/node_modules/theme/skin.css")
    );
}

/// The sidecar records the real directory of a Storybook folder. A projection keeps the written
/// name of a package, so it never equals the record of a folder that is a link in `node_modules`.
#[test]
fn a_storybook_folder_that_is_a_link_in_node_modules_matches_only_its_recorded_directory() {
    const FOLDER: &str = "/repo/deps/node_modules/named";
    const ACTUAL: &str = "/repo/deps/node_modules/actual";
    let stamp = InputStamp {
        storybook_setups: BTreeMap::from([(FOLDER.into(), Some(ACTUAL.into()))]),
        ..Default::default()
    };
    let matches = |selected: &'static str, kind| {
        let project = SourceTreeMock::project.each_call(matching!(_));
        let sources = Unimock::new(project.answers_arc(Arc::new(move |_, path| {
            assert_eq!(path, Path::new(FOLDER));
            Ok(Some(node(Path::new(selected), kind)))
        })));
        // The dependency tree answers no call, because the sidecar does not read it.
        stamp.matches(&SideTree {
            _base: None,
            ..tree(sources, Unimock::new(()), Unimock::new(()))
        })
    };
    for (selected, kind, expected) in [
        (ACTUAL, FileKind::Directory, true),
        ("/repo/deps/node_modules/later", FileKind::Directory, false),
        ("/outside/actual", FileKind::Directory, false),
        (ACTUAL, FileKind::File, false),
    ] {
        assert_eq!(matches(selected, kind), expected, "{selected} {kind:?}");
    }
}
