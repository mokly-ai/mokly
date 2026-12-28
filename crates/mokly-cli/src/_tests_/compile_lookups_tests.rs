//! The lookups of a failed import reach Serve through each adapter that can report it.

use std::collections::BTreeSet;
use std::fs;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{Code, Issue};
use mokly_catalogue::error::{CatalogueError, InternalError};
use mokly_cli::build::BuildError;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_css::error::CssError;
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::error::{self, GraphError};
use mokly_model::fixed;
use mokly_render::error::RenderError;
use mokly_sidecar::error::Error;
use mokly_source_interface::read_states::ReadStates;
use unimock::Unimock;

use super::{of, with_bundle};

fn folder() -> DirectoryDependency {
    DirectoryDependency {
        path: "rules/set".into(),
        glob: "**/*.txt".into(),
        origin: PluginInput {
            plugin: "rules".into(),
            stylesheet: "app/style.css".into(),
            import: None,
        },
    }
}

fn lookups() -> Box<CompileLookups> {
    Box::new(CompileLookups {
        inputs: WatchInputs {
            files: BTreeSet::from(["app/new/gone.css".into()]),
            ..WatchInputs::default()
        },
        reported: BTreeSet::from([folder()]),
        reads: Arc::new(ReadStates::new(Arc::new(Unimock::new(())))),
    })
}

fn missing_import(package: Option<&str>) -> CssError {
    let (stylesheet, specifier) = ("app/style.css".into(), "./new/gone.css".into());
    let error = match package {
        Some(package) => CssError::WorkspaceImport {
            stylesheet,
            specifier,
            package: package.into(),
        },
        None => CssError::Import {
            stylesheet,
            specifier,
        },
    };
    CssError::Repairable {
        source: Box::new(error),
        lookups: lookups(),
    }
}

fn attempt(failure: GraphError) -> BuildError {
    BuildError::Rendering {
        source: Box::new(GraphError::Attempt {
            failures: vec![failure],
            warnings: Vec::new(),
        }),
        warnings: Vec::new(),
    }
}

fn adapter(source: CssError) -> Box<RenderError> {
    Box::new(RenderError::Css { source })
}

#[test]
fn a_failed_import_keeps_its_lookups_in_every_preparation_failure() {
    for (case, error) in [
        (
            "a configured stylesheet",
            attempt(GraphError::Css {
                source: missing_import(None),
            }),
        ),
        (
            "a stylesheet that the render environment reads",
            attempt(GraphError::Internal(error::InternalError::Provider {
                source: adapter(missing_import(None)),
            })),
        ),
        (
            "a stylesheet that a module imports",
            BuildError::Catalogue {
                source: CatalogueError::Internal(InternalError::Provider {
                    source: adapter(missing_import(Some("theme"))),
                }),
            },
        ),
        (
            "a stylesheet of a module, with its catalogued text",
            BuildError::Catalogue {
                source: CatalogueError::Runtime {
                    source: missing_import(None).diagnostic().unwrap(),
                    cause: Some(adapter(missing_import(None))),
                },
            },
        ),
        (
            "a bundle that the sidecar rejects",
            BuildError::Catalogue {
                source: CatalogueError::Runtime {
                    source: missing_import(None).diagnostic().unwrap(),
                    cause: Some(Box::new(RenderError::Repairable {
                        source: Box::new(RenderError::Sidecar {
                            source: Error::Cancelled,
                        }),
                        lookups: lookups(),
                    })),
                },
            },
        ),
    ] {
        let files = of(&error).map(|lookups| lookups.inputs.files.clone());
        assert_eq!(
            files,
            Some(BTreeSet::from(["app/new/gone.css".into()])),
            "{case}"
        );
    }
}

#[test]
fn a_failure_after_a_good_bundle_has_the_files_of_the_bundle_and_its_own() {
    let bundle = || {
        let mut bundle = *lookups();
        bundle.inputs.files = BTreeSet::from(["lib/new.ts".into()]);
        bundle.reported.clear();
        bundle
    };
    let files = |error, bundle| {
        let lookups = with_bundle(&error, bundle)?.into_owned();
        Some(Vec::from_iter(lookups.inputs.files))
    };
    let invalid = || BuildError::Catalogue {
        source: CatalogueError::Invalid {
            issues: Vec::new(),
            warnings: Vec::new(),
        },
    };
    let stylesheet = || {
        attempt(GraphError::Css {
            source: missing_import(None),
        })
    };
    let both = ["app/new/gone.css", "lib/new.ts"]
        .map(String::from)
        .to_vec();
    assert_eq!(files(invalid(), None), None);
    assert_eq!(files(invalid(), Some(bundle())), Some(both[1..].to_vec()));
    assert_eq!(files(stylesheet(), None), Some(both[..1].to_vec()));
    assert_eq!(files(stylesheet(), Some(bundle())), Some(both));
    let error = stylesheet();
    let reported = &with_bundle(&error, Some(bundle())).unwrap().reported;
    assert_eq!(reported, &BTreeSet::from([folder()]));
}

#[test]
fn a_configured_path_without_a_file_is_the_lookup_of_its_failure() {
    let root = tempfile::tempdir().unwrap();
    let path = dunce::canonicalize(root.path()).unwrap().join("x.css");
    let issue = Issue::new(Code::ConfigInvalid, fixed!("x.css does not exist"));
    let of_issue = |issue| {
        let error = BuildError::Catalogue {
            source: CatalogueError::Config(issue),
        };
        of(&error).map(|lookups| lookups.into_owned())
    };
    assert!(of_issue(issue.clone()).is_none());
    let lookups = of_issue(issue.missing(path.clone())).unwrap();
    assert_eq!(
        lookups.inputs.files,
        BTreeSet::from([path.to_string_lossy().into_owned()])
    );
    assert!(!lookups.reads.changed(&path));
    fs::write(&path, "").unwrap();
    assert!(lookups.reads.changed(&path));
}

#[cfg(unix)]
#[test]
fn a_configured_path_behind_a_link_names_its_real_path_too() {
    let root = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(root.path()).unwrap();
    fs::create_dir(root.join("assets")).unwrap();
    std::os::unix::fs::symlink("assets", root.join("theme")).unwrap();
    let missing = root.join("theme/new/x.css");
    let issue = Issue::new(Code::ConfigInvalid, fixed!("x.css does not exist"));
    let error = BuildError::Catalogue {
        source: CatalogueError::Config(issue.missing(missing.clone())),
    };
    let lookups = of(&error).unwrap();
    let real = root.join("assets/new/x.css");
    let files = [&missing, &real].map(|path| path.to_string_lossy().into_owned());
    assert_eq!(lookups.inputs.files, BTreeSet::from(files));
    fs::create_dir(root.join("assets/new")).unwrap();
    fs::write(&real, "").unwrap();
    assert!(lookups.reads.changed(&missing) && lookups.reads.changed(&real));
}
