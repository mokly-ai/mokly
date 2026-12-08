//! Discovery races and physical ownership use the object-safe source boundary.

use std::io;
use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig};
use crate::discovery::{Discoverer, Discovery, Inventory};
use crate::error::CatalogueError;
use crate::storybook_roots::{self, StorybookEntry, StorybookReaderMock, StorybookStories};

fn config() -> ResolvedConfig {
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
            storybook: ".storybook".into(),
            directory: "/repo/specs".into(),
            identity: "/repo/specs".into(),
        }],
    }
}

fn error(message: &str, result: crate::error::Result<crate::discovery::Inventory>) {
    let CatalogueError::Config(issue) = result.unwrap_err() else {
        panic!()
    };
    assert_eq!(issue.message, message);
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
            SourceTreeMock::children
                .next_call(matching!((path) if *path==Path::new("/repo/specs")))
                .returns(Ok(vec![Child {
                    name: "home.screen.html".into(),
                    kind: FileKind::File,
                }])),
            SourceTreeMock::project
                .next_call(matching!((path) if *path==Path::new("/repo/specs/home.screen.html")))
                .returns(Ok(node)),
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
        SourceTreeMock::children
            .next_call(matching!((path) if *path==Path::new("/repo/specs")))
            .returns(Ok(vec![
                Child {
                    name: "target".into(),
                    kind: FileKind::Directory,
                },
                Child {
                    name: "gone".into(),
                    kind: FileKind::Directory,
                },
            ])),
        SourceTreeMock::children
            .next_call(matching!((path) if *path==Path::new("/repo/specs/gone")))
            .returns(Err(SourceError::Io {
                operation: "list",
                path: "/repo/specs/gone".into(),
                source: io::Error::from(io::ErrorKind::NotADirectory),
            })),
    )));
    let discovery: &dyn Discovery = &Discoverer { tree: mock };
    error(
        "root matches no file: specs; not searched: specs/gone, specs/target",
        discovery.discover(&config(), None),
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

#[test]
fn an_escaping_story_names_the_storybook_setting_of_its_part_and_stories_entry() {
    let mut parts = config();
    parts.input.parts = Some(vec![
        PartConfig::from_flat(&Config::default()),
        PartConfig::from_flat(&Config::default()),
    ]);
    parts.roots.insert(0, parts.roots[0].clone());
    parts.roots[0].input.dir = "docs".into();
    parts.roots[0].directory = "/repo/docs".into();
    parts.roots[0].identity = "/repo/docs".into();
    for (mut config, setting) in [(config(), "storybook"), (parts, "parts[1].storybook")] {
        let tree = Arc::new(Unimock::new((
            SourceTreeMock::project
                .each_call(matching!((path) if path.ends_with("specs") || path.ends_with("docs")))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: path.into(),
                        kind: FileKind::Directory,
                        lexical_kind: FileKind::Directory,
                    }))
                }),
            SourceTreeMock::children
                .each_call(matching!((path) if path.ends_with("specs") || path.ends_with("docs")))
                .answers(&|_, path| {
                    let name = if path.ends_with("docs") {
                        "home.md"
                    } else {
                        "home.stories.tsx"
                    };
                    Ok(vec![Child {
                        name: name.into(),
                        kind: FileKind::File,
                    }])
                }),
            SourceTreeMock::project
                .each_call(matching!((path) if path.ends_with("home.md")))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: path.into(),
                        kind: FileKind::File,
                        lexical_kind: FileKind::File,
                    }))
                }),
            SourceTreeMock::project
                .some_call(matching!((path) if path.ends_with("home.stories.tsx")))
                .returns(Ok(Some(Node {
                    identity: "/outside/home.stories.tsx".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::File,
                }))),
        )));
        let reader = Unimock::new(
            StorybookReaderMock::read
                .some_call(matching!(_))
                .returns(Ok(StorybookStories {
                    main: ".storybook/main.ts".into(),
                    entries: ["other.stories.tsx", "home.stories.tsx"]
                        .map(|files| StorybookEntry {
                            directory: "specs".into(),
                            files: files.into(),
                            ..Default::default()
                        })
                        .into(),
                    inputs: Default::default(),
                    dependency_directories: Vec::new(),
                })),
        );
        let last = config.roots.len() - 1;
        config.roots[last].input.dir.clear();
        storybook_roots::expand(&mut config, tree.as_ref(), &reader).unwrap();
        error(
            &format!(
                "file specs/home.stories.tsx resolves outside repoRoot; matched {setting} (.storybook/main.ts stories[1])"
            ),
            Discoverer { tree }.discover(&config, None),
        );
    }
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
