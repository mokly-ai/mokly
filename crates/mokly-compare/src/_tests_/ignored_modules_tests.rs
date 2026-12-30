//! The warnings of loaded modules that a later base cannot load keep each
//! path, directory, and package raw for the redactor, and print each of their
//! control characters escaped. The mock of `module_imports` gives a `'static`
//! value, so the test leaks the loaded inputs and the source tree.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_css::dependencies::ImportKind;
use mokly_git::identity::RepoPath;
use mokly_git::repository::{ClassifiedPath, RepositoryMock, WorkingPathStatus};
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::message_text::MessagePart;
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::warnings;

#[test]
fn module_warnings_keep_each_value_raw_and_print_its_controls_escaped() {
    let inputs: &'static BTreeMap<String, ImportKind> = Box::leak(Box::new(BTreeMap::from([
        ("vendor/to\tken/a.css".to_owned(), ImportKind::File),
        ("lib/to\tken/b.css".to_owned(), ImportKind::File),
        (
            "packages/ui/dist/to\tken.css".to_owned(),
            ImportKind::Package,
        ),
    ])));
    let tree: &'static dyn SourceTree = Box::leak(Box::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(
                    (path == Path::new("/repo/packages/ui/package.json")).then(|| Node {
                        identity: path.to_path_buf(),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }),
                )
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(br#"{"name":"@to\tken/ui"}"#.to_vec())),
    ))));
    let head = Unimock::new(
        RenderGenerationMock::module_imports
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Some(ModuleImports {
                    javascript: None,
                    stylesheet_inputs: inputs,
                    tree,
                })
            })),
    );
    let repository = Unimock::new(
        RepositoryMock::working_path_statuses
            .each_call(matching!(_))
            .answers(&|_, paths| Ok(paths.iter().map(classified).collect())),
    );
    let config = ResolvedConfig {
        input: Config::default(),
        repo_root: "/repo".into(),
        file: "/repo/mokly.config.json".into(),
        roots: Vec::new(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
    };

    let texts: Vec<(String, String)> = warnings(&repository, &config, &head)
        .unwrap()
        .iter()
        .map(|warning| {
            let raw = warning
                .message
                .parts()
                .iter()
                .map(MessagePart::text)
                .collect();
            (raw, warning.message.joined())
        })
        .collect();

    assert_eq!(
        texts,
        [
            (
                "module lib/to\tken/b.css is inside the submodule lib/to\tken, so a later base cannot load it",
                "module lib/to\\u0009ken/b.css is inside the submodule lib/to\\u0009ken, so a later base cannot load it",
            ),
            (
                "module packages/ui/dist/to\tken.css is ignored by Git, so a later base cannot load it; set moduleResolution.sourcePackages for @to\tken/ui",
                "module packages/ui/dist/to\\u0009ken.css is ignored by Git, so a later base cannot load it; set moduleResolution.sourcePackages for @to\\u0009ken/ui",
            ),
            (
                "module vendor/to\tken/a.css is inside the nested repository vendor/to\tken, so a later base cannot load it",
                "module vendor/to\\u0009ken/a.css is inside the nested repository vendor/to\\u0009ken, so a later base cannot load it",
            ),
        ]
        .map(|(raw, printed)| (raw.to_owned(), printed.to_owned()))
    );
}

#[test]
fn an_ignored_renderer_that_no_module_graph_holds_gets_a_warning() {
    let javascript: &'static JavaScriptGeneration = Box::leak(Box::default());
    let inputs: &'static BTreeMap<String, ImportKind> = Box::leak(Box::default());
    let tree: &'static dyn SourceTree = Box::leak(Box::new(Unimock::new(())));
    let head = Unimock::new(
        RenderGenerationMock::module_imports
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Some(ModuleImports {
                    javascript: Some(javascript),
                    stylesheet_inputs: inputs,
                    tree,
                })
            })),
    );
    let repository = Unimock::new(
        RepositoryMock::working_path_statuses
            .each_call(matching!(_))
            .answers(&|_, paths| Ok(paths.iter().map(classified).collect())),
    );
    let config = ResolvedConfig {
        input: Config {
            renderer: Some("generated/renderer.mjs".into()),
            ..Config::default()
        },
        repo_root: "/repo".into(),
        file: "/repo/mokly.config.json".into(),
        roots: Vec::new(),
        modules: ResolvedModules {
            renderers: vec![Some("generated/renderer.mjs".into())],
            ..ResolvedModules::default()
        },
        authored_inputs: Vec::new(),
    };

    let texts: Vec<String> = warnings(&repository, &config, &head)
        .unwrap()
        .iter()
        .map(|warning| warning.message.joined())
        .collect();

    assert_eq!(
        texts,
        ["module generated/renderer.mjs is ignored by Git, so a later base cannot load it"]
    );
}

#[test]
fn an_import_link_gets_a_warning_only_when_git_ignores_it() {
    let javascript: &'static JavaScriptGeneration = Box::leak(Box::new(JavaScriptGeneration {
        import_links: ["lib/to\tken/b.css", "linked/a.js", "vendor/to\tken/a.css"]
            .map(str::to_owned)
            .into(),
        ..JavaScriptGeneration::default()
    }));
    let inputs: &'static BTreeMap<String, ImportKind> = Box::leak(Box::default());
    let tree: &'static dyn SourceTree = Box::leak(Box::new(Unimock::new(())));
    let head = Unimock::new(
        RenderGenerationMock::module_imports
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Some(ModuleImports {
                    javascript: Some(javascript),
                    stylesheet_inputs: inputs,
                    tree,
                })
            })),
    );
    let repository = Unimock::new(
        RepositoryMock::working_path_statuses
            .each_call(matching!(_))
            .answers(&|_, paths| Ok(paths.iter().map(classified).collect())),
    );
    let config = ResolvedConfig {
        input: Config::default(),
        repo_root: "/repo".into(),
        file: "/repo/mokly.config.json".into(),
        roots: Vec::new(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
    };

    let texts: Vec<String> = warnings(&repository, &config, &head)
        .unwrap()
        .iter()
        .map(|warning| warning.message.joined())
        .collect();

    assert_eq!(
        texts,
        ["module linked/a.js is ignored by Git, so a later base cannot load it"]
    );
}

#[test]
fn two_spellings_of_one_file_give_one_warning() {
    let inputs: &'static BTreeMap<String, ImportKind> = Box::leak(Box::new(
        [
            ("generated/Cafe\u{301}.css", ImportKind::Package),
            ("generated/Caf\u{e9}.css", ImportKind::File),
            ("generated/Te\u{301}/a.css", ImportKind::File),
        ]
        .map(|(path, kind)| (path.to_owned(), kind))
        .into(),
    ));
    let tree: &'static dyn SourceTree = Box::leak(Box::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok((path == Path::new("/repo/package.json")).then(|| Node {
                    identity: path.to_path_buf(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(br#"{"name":"@token/ui"}"#.to_vec())),
    ))));
    let head = Unimock::new(
        RenderGenerationMock::module_imports
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Some(ModuleImports {
                    javascript: None,
                    stylesheet_inputs: inputs,
                    tree,
                })
            })),
    );
    let repository = Unimock::new(
        RepositoryMock::working_path_statuses
            .each_call(matching!(_))
            .answers(&|_, paths| {
                Ok(paths
                    .iter()
                    .map(|path| ClassifiedPath {
                        name: RepoPath::parse(&path.as_str().replace("e\u{301}", "\u{e9}"))
                            .unwrap(),
                        status: WorkingPathStatus::Ignored,
                    })
                    .collect())
            }),
    );
    let config = ResolvedConfig {
        input: Config::default(),
        repo_root: "/repo".into(),
        file: "/repo/mokly.config.json".into(),
        roots: Vec::new(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
    };

    let texts: Vec<String> = warnings(&repository, &config, &head)
        .unwrap()
        .iter()
        .map(|warning| warning.message.joined())
        .collect();

    assert_eq!(
        texts,
        [
            "module generated/Caf\u{e9}.css is ignored by Git, so a later base cannot load it; set moduleResolution.sourcePackages for @token/ui",
            "module generated/Te\u{301}/a.css is ignored by Git, so a later base cannot load it",
        ]
    );
}

fn classified(path: &RepoPath) -> ClassifiedPath {
    ClassifiedPath {
        name: path.clone(),
        status: status(path),
    }
}

fn status(path: &RepoPath) -> WorkingPathStatus {
    let directory = |value| RepoPath::parse(value).unwrap();
    match path.as_str() {
        "vendor/to\tken/a.css" => WorkingPathStatus::NestedRepository(directory("vendor/to\tken")),
        "lib/to\tken/b.css" => WorkingPathStatus::Submodule(directory("lib/to\tken")),
        _ => WorkingPathStatus::Ignored,
    }
}
