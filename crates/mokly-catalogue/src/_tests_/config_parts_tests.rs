//! Configuration parts keep their shape, ownership, and path bases.

use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::config::{ConfigLoader, Loader};
use crate::config_parts::PartConfig;
use crate::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig};
use crate::config_validation::parse;
use crate::diagnostic::Code;
use crate::error::CatalogueError;
use crate::storybook_roots::{self, StorybookEntry, StorybookReaderMock, StorybookStories};

/// Each case drops the first field of the case before. The fields of each
/// case run against the documented order, so the order of the message cannot
/// come from the text.
#[test]
fn parts_shape_rejects_a_flat_part_field_before_schema_validation() {
    for (fields, first) in [
        (
            r#""storybook":".storybook","stylesheets":[],"postcss":"postcss.config.mjs","renderer":"renderer.tsx","roots":[{"dir":"specs"}]"#,
            "roots",
        ),
        (
            r#""storybook":".storybook","stylesheets":[],"postcss":"postcss.config.mjs","renderer":"renderer.tsx""#,
            "renderer",
        ),
        (
            r#""storybook":".storybook","stylesheets":[],"postcss":"postcss.config.mjs""#,
            "postcss",
        ),
        (
            r#""storybook":".storybook","stylesheets":[]"#,
            "stylesheets",
        ),
        (r#""storybook":".storybook""#, "storybook"),
    ] {
        let text = format!(r#"{{"parts":[{{"dir":"docs"}}],{fields}}}"#);
        let CatalogueError::Config(issue) = parse(&text, "mokly.config.json").unwrap_err() else {
            panic!("expected a configuration error for {text}")
        };
        assert_eq!(issue.code, Code::ConfigInvalid, "{text}");
        assert_eq!(
            issue.message,
            format!(
                "{first}: a configuration with parts sets this field in a part, not at the top level"
            ),
            "{text}"
        );
    }
}

#[test]
fn an_empty_parts_list_fails_and_names_parts() {
    let error = parse(r#"{"parts":[]}"#, "mokly.config.json").unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.code, Code::ConfigInvalid);
    assert_eq!(issue.message, "parts: [] has less than 1 item");
}

#[test]
fn unknown_fields_inside_a_part_keep_their_field_name() {
    let error = parse(r#"{"parts":[{"unknown":true}]}"#, "mokly.config.json").unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.message, "unknown configuration field: unknown");
}

#[test]
fn stylesheet_matches_are_unique_inside_each_part() {
    let error = parse(
        r#"{"parts":[{"stylesheets":[{"match":"**","stylesheets":[]},{"match":"**","stylesheets":[]}]}]}"#,
        "mokly.config.json",
    )
    .unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(
        issue.message,
        "parts[0].stylesheets[1].match: duplicate match **"
    );
}

#[test]
fn repeated_root_text_in_different_part_bases_resolves_separately() {
    let tree = parts_tree(
        br#"{"parts":[{"dir":"docs","roots":[{"dir":"specs"}]},{"dir":"examples","roots":[{"dir":"specs"}]}]}"#,
    );
    let resolved = Loader { tree }
        .load(Path::new("/repo"), Some("mokly.config.json"))
        .unwrap();
    assert_eq!(
        resolved
            .roots
            .iter()
            .map(|root| root.directory.as_path())
            .collect::<Vec<_>>(),
        [
            Path::new("/repo/docs/specs"),
            Path::new("/repo/examples/specs")
        ]
    );
}

#[test]
fn repeated_resolved_root_directory_across_parts_fails_with_the_part_setting() {
    let tree = parts_tree(
        br#"{"parts":[{"dir":"docs","roots":[{"dir":"specs"}]},{"dir":"docs","roots":[{"dir":"specs"}]}]}"#,
    );
    let CatalogueError::Config(issue) = Loader { tree }
        .load(Path::new("/repo"), Some("mokly.config.json"))
        .unwrap_err()
    else {
        panic!("expected a configuration error")
    };
    assert_eq!(
        issue.message,
        "parts[1].roots[0].dir: duplicate directory specs"
    );
}

#[test]
fn a_root_after_an_expanded_storybook_root_keeps_its_part() {
    let root = |dir: &str| RootConfig {
        dir: dir.into(),
        files: None,
        path: None,
        transparent: None,
    };
    let part = |dir: &str, roots: Vec<RootConfig>, storybook: Option<&str>| PartConfig {
        dir: Some(dir.into()),
        roots: Some(roots),
        renderer: None,
        postcss: None,
        stylesheets: None,
        storybook: storybook.map(|folder| StorybookConfig::Folder(folder.into())),
    };
    let stories = root("");
    let specs = root("specs");
    let mut config = ResolvedConfig {
        input: Config {
            parts: Some(vec![
                part("ui", vec![stories.clone()], Some(".storybook")),
                part("docs", vec![specs.clone()], None),
            ]),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: vec![
            ResolvedRoot {
                input: stories,
                directory: "/repo/ui/.storybook".into(),
                identity: "/repo/ui/.storybook".into(),
                storybook: Default::default(),
            },
            ResolvedRoot {
                input: specs,
                directory: "/repo/docs/specs".into(),
                identity: "/repo/docs/specs".into(),
                storybook: Default::default(),
            },
        ],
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
                main: "ui/.storybook/main.ts".into(),
                entries: ["ui/buttons", "ui/forms"]
                    .map(|directory| StorybookEntry {
                        directory: directory.into(),
                        files: "*.stories.tsx".into(),
                        ..Default::default()
                    })
                    .into(),
                inputs: Default::default(),
                dependency_directories: Vec::new(),
            })),
    );
    storybook_roots::expand(&mut config, &tree, &reader).unwrap();
    assert_eq!(
        (0..config.roots.len())
            .map(|index| config.part_index_for_root(index))
            .collect::<Vec<_>>(),
        [0, 0, 1]
    );
}

fn parts_tree(config: &[u8]) -> Arc<Unimock> {
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let directory = path == Path::new("/repo")
                    || path == Path::new("/repo/docs")
                    || path == Path::new("/repo/docs/specs")
                    || path == Path::new("/repo/examples")
                    || path == Path::new("/repo/examples/specs");
                let node = if path == Path::new("/repo/mokly.config.json") {
                    Some(Node {
                        identity: path.into(),
                        kind: FileKind::File,
                        lexical_kind: FileKind::File,
                    })
                } else if directory {
                    Some(Node {
                        identity: path.into(),
                        kind: FileKind::Directory,
                        lexical_kind: FileKind::Directory,
                    })
                } else {
                    None
                };
                Ok(node)
            }),
        SourceTreeMock::read
            .next_call(matching!((path) if *path == Path::new("/repo/mokly.config.json")))
            .returns(Ok(config.to_vec())),
    )))
}
