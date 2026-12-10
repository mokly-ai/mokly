//! Discovery races and physical ownership use the object-safe source boundary.

use std::io;
use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTreeMock};
use unimock::{Clause, MockFn, Unimock, matching};

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig};
use crate::discovery::{Discoverer, Discovery, Inventory};
use crate::error::CatalogueError;

pub(super) fn config() -> ResolvedConfig {
    ResolvedConfig {
        modules: Default::default(),
        authored_inputs: Vec::new(),
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        roots: vec![ResolvedRoot {
            input: RootConfig {
                dir: "specs".into(),
                files: None,
                path: None,
                transparent: None,
            },
            storybook: Default::default(),
            directory: "/repo/specs".into(),
            identity: "/repo/specs".into(),
        }],
    }
}

pub(super) fn error(message: &str, result: crate::error::Result<crate::discovery::Inventory>) {
    let actual = result.unwrap_err();
    let CatalogueError::Config(issue) = actual else {
        panic!("expected configuration error {message:?}, got {actual:?}")
    };
    assert_eq!(issue.message, message);
}

pub(super) fn child(name: &str, kind: FileKind) -> Child {
    Child {
        name: name.into(),
        kind,
    }
}

pub(super) fn specs_children(children: Vec<Child>) -> impl Clause {
    SourceTreeMock::children
        .next_call(matching!((path) if *path == Path::new("/repo/specs")))
        .returns(Ok(children))
}

pub(super) fn omitted_paths(paths: &[&str]) -> impl Clause {
    SourceTreeMock::non_native_paths
        .some_call(matching!((path) if *path == Path::new("/repo/specs")))
        .returns(Ok(paths.iter().map(|path| (*path).into()).collect()))
}

pub(super) fn directory_projection(path: &'static str) -> impl Clause {
    SourceTreeMock::project
        .each_call(matching!((candidate) if *candidate == Path::new(path)))
        .answers(&|_, path| {
            Ok(Some(Node {
                identity: path.into(),
                lexical_kind: FileKind::Directory,
                kind: FileKind::Directory,
            }))
        })
}

#[test]
fn vanished_or_replaced_only_candidates_are_listed_under_not_searched() {
    for node in [
        None,
        Some(Node {
            identity: "/repo/specs/home.screen.html".into(),
            kind: FileKind::Directory,
            lexical_kind: FileKind::Directory,
        }),
    ] {
        let mock = Arc::new(Unimock::new((
            specs_children(vec![child("home.screen.html", FileKind::File)]),
            SourceTreeMock::project
                .next_call(matching!((path) if *path==Path::new("/repo/specs/home.screen.html")))
                .returns(Ok(node)),
            omitted_paths(&[]),
        )));
        let discovery: &dyn Discovery = &Discoverer { tree: mock };
        error(
            "root matches no file: specs; not searched: specs/home.screen.html",
            discovery.discover(&config(), None),
        );
    }
}

#[test]
fn non_benign_candidate_projection_reports_the_relative_path_and_code() {
    let mock = Arc::new(Unimock::new((
        SourceTreeMock::children
            .next_call(matching!(_))
            .returns(Ok(vec![Child {
                name: "home.md".into(),
                kind: FileKind::File,
            }])),
        SourceTreeMock::project
            .next_call(matching!(_))
            .returns(Err(SourceError::Io {
                operation: "project",
                path: "/repo/specs/home.md".into(),
                source: io::Error::from(io::ErrorKind::PermissionDenied),
            })),
    )));
    let discovery: &dyn Discovery = &Discoverer { tree: mock };
    error("specs/home.md: EACCES", discovery.discover(&config(), None));
}

#[test]
fn vanished_directories_are_benign_and_denied_directory_names_are_not_opened() {
    let mock = Arc::new(Unimock::new((
        specs_children(vec![
            child("target", FileKind::Directory),
            child("gone", FileKind::Directory),
        ]),
        SourceTreeMock::children
            .next_call(matching!((path) if *path==Path::new("/repo/specs/gone")))
            .returns(Err(SourceError::Io {
                operation: "list",
                path: "/repo/specs/gone".into(),
                source: io::Error::from(io::ErrorKind::NotADirectory),
            })),
        omitted_paths(&[r"target/old\x.md"]),
    )));
    let discovery: &dyn Discovery = &Discoverer { tree: mock };
    error(
        "root matches no file: specs; not searched: specs/gone, specs/target",
        discovery.discover(&config(), None),
    );
}

#[test]
fn omitted_files_below_the_output_directory_are_skipped() {
    let tree = Arc::new(Unimock::new((
        directory_projection("/repo/specs/out"),
        specs_children(vec![child("out", FileKind::Directory)]),
        omitted_paths(&[r"out/old\x.md"]),
    )));
    error(
        "root matches no file: specs; not searched: specs/out",
        Discoverer { tree }.discover(&config(), Some(Path::new("/repo/specs/out"))),
    );
}

#[test]
fn omitted_folder_records_are_skipped_even_when_the_root_glob_matches() {
    let tree = Arc::new(Unimock::new((
        specs_children(Vec::new()),
        omitted_paths(&[r"old\x/_folder.json"]),
    )));
    let mut config = config();
    config.roots[0].input.files = Some(vec!["**/_folder.json".into()]);
    error(
        "root matches no file: specs",
        Discoverer { tree }.discover(&config, None),
    );
}

#[test]
fn physical_aliases_cannot_escape_the_repository() {
    let mock = Arc::new(Unimock::new((
        SourceTreeMock::children
            .next_call(matching!(_))
            .returns(Ok(vec![Child {
                name: "home.md".into(),
                kind: FileKind::File,
            }])),
        SourceTreeMock::project
            .next_call(matching!(_))
            .returns(Ok(Some(Node {
                identity: "/outside/home.md".into(),
                kind: FileKind::File,
                lexical_kind: FileKind::File,
            }))),
    )));
    let discovery: &dyn Discovery = &Discoverer { tree: mock };
    error(
        "file specs/home.md resolves outside repoRoot; matched roots[0].files",
        discovery.discover(&config(), None),
    );
}

fn overlapping_discovery(config: &ResolvedConfig) -> crate::error::Result<Inventory> {
    let children = || {
        vec![
            Child {
                name: "a-gone.md".into(),
                kind: FileKind::File,
            },
            Child {
                name: "home.md".into(),
                kind: FileKind::File,
            },
        ]
    };
    let mock = Arc::new(Unimock::new((
        SourceTreeMock::children
            .next_call(matching!(_))
            .returns(Ok(children())),
        SourceTreeMock::project
            .next_call(matching!((path) if path.ends_with("a-gone.md")))
            .returns(Ok(None)),
        SourceTreeMock::project
            .next_call(matching!((path) if path.ends_with("home.md")))
            .returns(Ok(Some(Node {
                identity: "/repo/specs/home.md".into(),
                kind: FileKind::File,
                lexical_kind: FileKind::File,
            }))),
        SourceTreeMock::children
            .next_call(matching!(_))
            .returns(Ok(children())),
        omitted_paths(&[]),
    )));
    let discovery: &dyn Discovery = &Discoverer { tree: mock };
    discovery.discover(config, None)
}

#[test]
fn overlapping_roots_validate_accepted_and_vanished_candidates_once_per_pass() {
    let mut config = config();
    config.roots.push(config.roots[0].clone());
    error(
        "file specs/home.md is matched by roots[0] and roots[1]",
        overlapping_discovery(&config),
    );
}

#[test]
fn overlapping_roots_of_two_parts_name_each_part() {
    let mut config = config();
    config.roots.push(config.roots[0].clone());
    let part = PartConfig {
        roots: Some(vec![config.roots[0].input.clone()]),
        ..PartConfig::from_flat(&Config::default())
    };
    config.input.parts = Some(vec![part.clone(), part]);
    error(
        "file specs/home.md is matched by parts[0].roots[0] and parts[1].roots[0]",
        overlapping_discovery(&config),
    );
}
