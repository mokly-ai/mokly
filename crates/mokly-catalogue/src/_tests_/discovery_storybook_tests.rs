//! Discovery of roots that `main.*` of a Storybook folder gives.

use std::sync::Arc;

use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig};
use crate::discovery::{Discoverer, Discovery};
use crate::storybook_roots::{self, StorybookEntry, StorybookReaderMock, StorybookStories};

use super::discovery_tests::{config, directory_projection, error, omitted_paths, specs_children};

fn storybook_config(tree: &dyn SourceTree, patterns: &[&str]) -> ResolvedConfig {
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_))
            .returns(Ok(StorybookStories {
                main: ".storybook/main.ts".into(),
                entries: patterns
                    .iter()
                    .map(|&files| StorybookEntry {
                        directory: "specs".into(),
                        files: files.into(),
                        ..Default::default()
                    })
                    .collect(),
                inputs: Default::default(),
                dependency_directories: Vec::new(),
            })),
    );
    let mut config = config();
    config.roots[0].input.dir.clear();
    storybook_roots::expand(&mut config, tree, &reader).unwrap();
    config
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
            SourceTreeMock::non_native_paths
                .each_call(matching!(_))
                .answers(&|_, _| Ok(Vec::new())),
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

#[test]
fn omitted_non_stories_are_skipped_by_storybook_roots() {
    let tree = Arc::new(Unimock::new((
        directory_projection("/repo/specs"),
        specs_children(Vec::new()),
        omitted_paths(&[r"old\x.md"]),
    )));
    let config = storybook_config(tree.as_ref(), &["*.md"]);
    error(
        "root matches no file: .storybook",
        Discoverer { tree }.discover(&config, None),
    );
}
