//! Provider source names stay relative before any source-tree access.

use std::sync::Arc;

use mokly_model::axes::EntryKind;
use mokly_model::catalogue::SourceLocation;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::config_types::{Config, ResolvedConfig, ResolvedModules, ResolvedRoot, RootConfig};
use crate::definition_provider::{DefinitionProviderMock, Definitions, ProvidedDefinition};
use crate::discovery::{DiscoveryMock, Inventory, SourceFile, SourceKind};
use crate::error::CatalogueError;
use crate::input::EntryInput;
use crate::preparation::{Builder, CatalogueBuilder};

#[test]
fn rooted_provider_sources_fail_before_projection() {
    for source in [
        "/repo/private.txt",
        "//host/share/private.txt",
        "\\repo\\private.txt",
    ] {
        let boundaries = Arc::new(Unimock::new((
            DiscoveryMock::discover
                .next_call(matching!(_, _))
                .returns(Ok(Inventory::default())),
            DefinitionProviderMock::describe
                .next_call(matching!(_, _))
                .returns(Ok(Definitions {
                    sources: vec![source.into()],
                    ..Default::default()
                })),
        )));
        let config = ResolvedConfig {
            input: Config {
                renderer: Some("renderer.tsx".into()),
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: ResolvedModules {
                renderer: Some("renderer.tsx".into()),
                ..Default::default()
            },
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        let builder = Builder {
            tree: Arc::new(Unimock::new(())),
            discovery: boundaries.clone(),
            definitions: boundaries,
        };
        let CatalogueError::Invalid { issues, .. } = builder.prepare(&config, None).unwrap_err()
        else {
            panic!()
        };
        assert!(issues.iter().any(|issue| {
            issue.code.as_str() == "config-invalid"
                && issue.message == format!("invalid inventoried source {source}")
        }));
    }
}

#[test]
fn invalid_defining_modules_report_one_issue_each_in_utf16_order() {
    let javascript = "specs/entry.mockup.ts";
    let colon = "specs/Ｚ/helper:page.ts";
    let backslash = r"specs/𝒜/helper\page.ts";
    let entries = [
        (colon, javascript, "one"),
        (colon, "specs/missing.mockup.ts", "two"),
        (javascript, javascript, "valid"),
        (backslash, javascript, "three"),
    ]
    .map(|(source, exporting_file, path)| ProvidedDefinition {
        exporting_file: exporting_file.into(),
        source: SourceLocation {
            path: source.into(),
            line: 12,
            column: 7,
            export: Some(path.into()),
        },
        kind: EntryKind::Screen,
        input: EntryInput {
            title: path.into(),
            path: Some(path.into()),
            ..Default::default()
        },
        rendering: Default::default(),
        stories: Default::default(),
    });
    let mock = Arc::new(Unimock::new((
        DiscoveryMock::discover
            .some_call(matching!(_, _))
            .returns(Ok(Inventory {
                files: vec![SourceFile {
                    path: javascript.into(),
                    absolute: "/repo/specs/entry.mockup.ts".into(),
                    identity: javascript.into(),
                    root_index: 0,
                    kind: SourceKind::Module,
                    excluded: false,
                }],
                sources: vec![javascript.into()],
                ..Default::default()
            })),
        DefinitionProviderMock::describe
            .some_call(matching!(_, _))
            .returns(Ok(Definitions {
                entries: entries.into(),
                sources: vec![colon.into(), backslash.into()],
                ..Default::default()
            })),
        SourceTreeMock::project
            .some_call(matching!((path) if path.ends_with("Ｚ/helper:page.ts")))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
    )));
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: vec![ResolvedRoot {
            input: RootConfig {
                dir: "specs".into(),
                files: None,
                path: None,
                transparent: None,
                storybook: None,
            },
            directory: "/repo/specs".into(),
            identity: "/repo/specs".into(),
            storybook: ".storybook".into(),
        }],
    };
    let builder: &dyn CatalogueBuilder = &Builder {
        tree: mock.clone(),
        discovery: mock.clone(),
        definitions: mock,
    };
    let CatalogueError::Invalid { issues, .. } = builder.prepare(&config, None).unwrap_err() else {
        panic!()
    };
    let actual: Vec<_> = issues
        .iter()
        .map(|issue| {
            json!({
                "code": issue.code.as_str(),
                "message": issue.message,
                "location": issue.location,
                "entryPath": issue.entry_path,
                "messageHasLocation": issue.message_has_location,
            })
        })
        .collect();
    assert_eq!(
        json!(actual),
        json!([
            {
                "code": "config-invalid",
                "message": r"invalid inventoried source specs/𝒜/helper\page.ts",
                "location": null,
                "entryPath": null,
                "messageHasLocation": false,
            },
            {
                "code": "invalid-source-path",
                "message": r"specs/𝒜/helper\page.ts: the path has a backslash or a colon; rename the file or its directory",
                "location": {"path": r"specs/𝒜/helper\page.ts", "line": 0, "column": 0},
                "entryPath": null,
                "messageHasLocation": true,
            },
            {
                "code": "invalid-source-path",
                "message": "specs/Ｚ/helper:page.ts: the path has a backslash or a colon; rename the file or its directory",
                "location": {"path": "specs/Ｚ/helper:page.ts", "line": 0, "column": 0},
                "entryPath": null,
                "messageHasLocation": true,
            },
        ])
    );
}
