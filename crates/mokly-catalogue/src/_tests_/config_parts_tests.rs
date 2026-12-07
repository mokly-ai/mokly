//! Configuration parts keep their shape, ownership, and path bases.

use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::config::{ConfigLoader, Loader};
use crate::config_validation::parse;
use crate::diagnostic::Code;
use crate::error::CatalogueError;

#[test]
fn parts_shape_rejects_a_flat_part_field_before_schema_validation() {
    let error = parse(
        r#"{"parts":[{"dir":"docs"}],"renderer":"renderer.tsx"}"#,
        "mokly.config.json",
    )
    .unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(
        issue.message,
        "renderer: a configuration with parts sets this field in a part, not at the top level"
    );
}

#[test]
fn parts_must_not_be_empty() {
    let error = parse(r#"{"parts":[]}"#, "mokly.config.json").unwrap_err();
    let CatalogueError::Config(issue) = error else {
        panic!("expected a configuration error")
    };
    assert_eq!(issue.code, Code::ConfigInvalid);
    assert!(issue.message.contains("parts"), "{}", issue.message);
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
fn a_part_directory_link_outside_repo_root_names_the_part_setting() {
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let (identity, kind, lexical_kind) =
                    if path == Path::new("/settings/mokly.config.json") {
                        (path.into(), FileKind::File, FileKind::File)
                    } else if path == Path::new("/settings/repository") {
                        ("/repo".into(), FileKind::Directory, FileKind::Symlink)
                    } else if path == Path::new("/outside") {
                        (path.into(), FileKind::Directory, FileKind::Symlink)
                    } else {
                        return Ok(None);
                    };
                Ok(Some(Node {
                    identity,
                    kind,
                    lexical_kind,
                }))
            }),
        SourceTreeMock::read
            .next_call(matching!((path) if *path == Path::new("/settings/mokly.config.json")))
            .returns(Ok(
                br#"{"repoRoot":"repository","parts":[{"dir":"../outside"}]}"#.to_vec(),
            )),
    )));
    let CatalogueError::Config(issue) = Loader { tree }
        .load(Path::new("/settings"), Some("mokly.config.json"))
        .unwrap_err()
    else {
        panic!("expected a configuration error")
    };
    assert_eq!(
        issue.message,
        "parts[0].dir: ../outside is outside repoRoot"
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
