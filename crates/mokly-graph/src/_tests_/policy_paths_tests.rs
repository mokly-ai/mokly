//! Case aliases of private directories stay private; a parent-segment
//! spelling names only its normalized root.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_compiler::{CompilerConfig, CompilerName};
use mokly_catalogue::config_types::{
    Config, ModuleResolution, ResolvedConfig, ResolvedRoot, RootConfig,
};
use mokly_css::dependencies::PluginInput;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::policy::{FilePolicy, PublicPolicy};
use crate::public_denial::PublicDenial;

#[test]
fn a_case_alias_of_the_output_directory_stays_private() {
    let tree = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let directory = path.extension().is_none();
                Ok(Some(Node {
                    identity: if directory {
                        "/repo/site".into()
                    } else {
                        "/repo/site/logo.svg".into()
                    },
                    lexical_kind: if directory {
                        FileKind::Directory
                    } else {
                        FileKind::File
                    },
                    kind: if directory {
                        FileKind::Directory
                    } else {
                        FileKind::File
                    },
                }))
            }),
    ));
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let policy = FilePolicy::new(
        tree,
        &config,
        &[],
        BTreeMap::new(),
        Some(Path::new("/repo/site")),
    )
    .unwrap();
    assert_eq!(
        policy.check("SITE/logo.svg").unwrap_err(),
        PublicDenial::Private
    );
    assert_eq!(
        policy.recheck("SITE/logo.svg").unwrap_err(),
        PublicDenial::Private
    );
}

#[test]
fn case_aliases_of_private_source_files_keep_their_classification() {
    for (path, sources, expected) in [
        (
            "PRIVATE.TXT",
            vec!["private.txt".into()],
            PublicDenial::Listed,
        ),
        ("PRIVATE.SOURCE.TS", vec![], PublicDenial::Reserved),
        ("NODE_MODULES/private.txt", vec![], PublicDenial::Dependency),
        ("SPECS/HOME.SCREEN.HTML", vec![], PublicDenial::RootMatch),
    ] {
        let tree = Arc::new(Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    let kind = if path.extension().is_none() {
                        FileKind::Directory
                    } else {
                        FileKind::File
                    };
                    Ok(Some(Node {
                        identity: path.to_string_lossy().to_ascii_lowercase().into(),
                        lexical_kind: kind,
                        kind,
                    }))
                }),
        ));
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
                },
                storybook: Default::default(),
                directory: "/repo/specs".into(),
                identity: "/repo/specs".into(),
            }],
        };
        let policy = FilePolicy::new(tree, &config, &sources, BTreeMap::new(), None).unwrap();
        assert_eq!(policy.check(path).unwrap_err(), expected);
        assert_eq!(policy.recheck(path).unwrap_err(), expected);
    }
}

#[test]
fn a_parent_segment_package_root_is_private_without_canonical_projection() {
    let tree = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let kind = if path.extension().is_none() {
                    FileKind::Directory
                } else {
                    FileKind::File
                };
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: kind,
                    kind,
                }))
            }),
    ));
    let config = ResolvedConfig {
        input: Config {
            module_resolution: Some(ModuleResolution {
                package_roots: Some(vec!["../packages/ui".into()]),
                ..Default::default()
            }),
            ..Default::default()
        },
        file: "/repo/tools/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let policy = FilePolicy::new(tree, &config, &[], BTreeMap::new(), None).unwrap();
    for path in ["packages/ui/private.txt", "packages/ui/src/index.ts"] {
        assert_eq!(policy.check(path).unwrap_err(), PublicDenial::Private);
        assert_eq!(policy.recheck(path).unwrap_err(), PublicDenial::Private);
    }
    assert_eq!(
        policy.check("packages/other.txt").unwrap().path,
        "packages/other.txt"
    );
}

#[test]
fn a_parent_segment_spelling_keeps_only_its_normalized_root_private() {
    let tree = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let kind = if path.extension().is_none() {
                    FileKind::Directory
                } else {
                    FileKind::File
                };
                let identity = if path == Path::new("/repo/tools/link/../ui") {
                    "/repo/deep/ui".into()
                } else {
                    path.into()
                };
                Ok(Some(Node {
                    identity,
                    lexical_kind: kind,
                    kind,
                }))
            }),
    ));
    let config = ResolvedConfig {
        input: Config {
            module_resolution: Some(ModuleResolution {
                package_roots: Some(vec!["link/../ui".into()]),
                ..Default::default()
            }),
            ..Default::default()
        },
        file: "/repo/tools/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let policy = FilePolicy::new(tree, &config, &[], BTreeMap::new(), None).unwrap();
    assert_eq!(
        policy.check("tools/ui/private.txt").unwrap_err(),
        PublicDenial::Private
    );
    for path in ["deep/ui/public.txt", "deep/other.txt"] {
        assert_eq!(policy.check(path).unwrap().path, path);
    }
}

#[test]
fn a_plugin_reported_file_names_its_literal_path_in_the_exclusion() {
    for (compiler, reported) in [
        (
            None,
            "PostCSS plugin tailwind reported it as a dependency of styles/site.css; exclude it from the plugin's sources (Tailwind: @source not \"../content/équipe logo.html\" or source(none) with explicit @source)",
        ),
        (
            Some(CompilerConfig::Name(CompilerName::Vite)),
            "the Vite setup reported it as a dependency of styles/site.css; exclude it from the plugin's sources (Tailwind: @source not \"../content/équipe logo.html\")",
        ),
    ] {
        let file = "content/équipe logo.html";
        let tree = Arc::new(Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    let kind = if path.extension().is_none() {
                        FileKind::Directory
                    } else {
                        FileKind::File
                    };
                    Ok(Some(Node {
                        identity: path.into(),
                        lexical_kind: kind,
                        kind,
                    }))
                }),
        ));
        let config = ResolvedConfig {
            input: Config {
                compiler,
                ..Default::default()
            },
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        let mut policy =
            FilePolicy::new(tree, &config, &[file.into()], BTreeMap::new(), None).unwrap();
        policy.plugin_inputs.insert(
            file.into(),
            PluginInput {
                plugin: "tailwind".into(),
                stylesheet: "styles/site.css".into(),
                import: None,
            },
        );
        assert_eq!(policy.check(file).unwrap_err().reason().joined(), reported);
    }
}
