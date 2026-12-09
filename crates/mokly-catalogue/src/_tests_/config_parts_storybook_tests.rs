//! Configuration parts keep the part of each root through Storybook
//! expansion, and parts that name one Storybook folder read it once.

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig};
use crate::discovery::{SourceFile, SourceKind};
use crate::storybook_roots::{self, StorybookEntry, StorybookReaderMock, StorybookStories};

#[test]
fn a_root_after_an_expanded_storybook_root_keeps_its_part() {
    let mut config = storybook_parts([
        (
            "ui",
            root(""),
            Some(folder(".storybook")),
            "/repo/ui/.storybook",
        ),
        ("docs", root("specs"), None, "/repo/docs/specs"),
    ]);
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_))
            .returns(Ok(ui_main(&["ui/buttons", "ui/forms"]))),
    );
    storybook_roots::expand(&mut config, &directory_tree(), &reader).unwrap();
    assert_eq!(
        (0..config.roots.len())
            .map(|index| config.part_index_for_root(index))
            .collect::<Vec<_>>(),
        [0, 0, 1]
    );
}

/// The second part names the folder of the first through another base
/// folder, and its `url` makes it read the folder for the titles of its
/// stories.
#[test]
fn two_parts_with_one_storybook_folder_read_it_once() {
    let linked = StorybookConfig::Options {
        config: "../ui/.storybook".into(),
        url: Some("https://storybook.example.com".into()),
    };
    let mut config = storybook_parts([
        (
            "ui",
            root(""),
            Some(folder(".storybook")),
            "/repo/ui/.storybook",
        ),
        ("docs", root("specs"), Some(linked), "/repo/docs/specs"),
    ]);
    let reader = Unimock::new(
        StorybookReaderMock::read
            .some_call(matching!(_, "ui/.storybook", true))
            .returns(Ok(ui_main(&["ui/buttons"])))
            .once(),
    );
    storybook_roots::expand(&mut config, &directory_tree(), &reader).unwrap();
    let story = SourceFile {
        path: "docs/specs/card.stories.tsx".into(),
        absolute: "/repo/docs/specs/card.stories.tsx".into(),
        identity: "docs/specs/card.stories.tsx".into(),
        root_index: 1,
        kind: SourceKind::Stories,
        excluded: false,
    };
    assert_eq!(
        config
            .storybook_entries(&[story])
            .into_keys()
            .collect::<Vec<_>>(),
        ["ui/.storybook"]
    );
}

/// A loaded parts configuration with one root in each part: the base folder,
/// the root, the Storybook folder, and the directory of the root.
fn storybook_parts<const N: usize>(
    parts: [(&str, RootConfig, Option<StorybookConfig>, &str); N],
) -> ResolvedConfig {
    let (parts, roots) = parts
        .into_iter()
        .map(|(dir, root, storybook, directory)| {
            let part = PartConfig {
                dir: Some(dir.into()),
                roots: Some(vec![root.clone()]),
                renderer: None,
                postcss: None,
                stylesheets: None,
                storybook,
            };
            let resolved = ResolvedRoot {
                input: root,
                directory: directory.into(),
                identity: directory.into(),
                storybook: Default::default(),
            };
            (part, resolved)
        })
        .unzip();
    ResolvedConfig {
        input: Config {
            parts: Some(parts),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots,
    }
}

fn root(dir: &str) -> RootConfig {
    RootConfig {
        dir: dir.into(),
        files: None,
        path: None,
        transparent: None,
    }
}

fn folder(path: &str) -> StorybookConfig {
    StorybookConfig::Folder(path.into())
}

fn directory_tree() -> Unimock {
    Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    kind: FileKind::Directory,
                    lexical_kind: FileKind::Directory,
                }))
            }),
    )
}

/// The main file of `ui/.storybook`, with one stories entry for each directory.
fn ui_main(directories: &[&str]) -> StorybookStories {
    StorybookStories {
        main: "ui/.storybook/main.ts".into(),
        entries: directories
            .iter()
            .map(|directory| StorybookEntry {
                directory: (*directory).into(),
                files: "*.stories.tsx".into(),
                ..Default::default()
            })
            .collect(),
        inputs: Default::default(),
        dependency_directories: Vec::new(),
    }
}
