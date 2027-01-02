//! Optional watch mapping preserves cancellation and required source projection errors.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use mokly_css::error::{CssError, InternalError};
use mokly_css::resolution::Resolution;
use mokly_css::types::StylesheetRoot;
use mokly_sidecar::failed_lookups::{FailedLookups, LIMITED};
use mokly_sidecar::methods::ModuleResolution;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::side::SideInputs;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler};

fn side() -> SideInputs {
    SideInputs {
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        module_resolution: ModuleResolution::default(),
        configuration_directory: String::new(),
        context: "head".into(),
        dependency_aliases: BTreeMap::from([("node_modules".into(), "node_modules".into())]),
        vite_inputs: None,
        dependency_roots: vec!["/repo/node_modules".into()],
    }
}

#[test]
fn both_optional_watch_mapping_stages_preserve_cancellation() {
    for input in ["node_modules/theme/tokens.css", "tokens.css"] {
        let sources = Arc::new(Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| Err(SourceError::Cancelled { path: path.into() })),
        ));
        let compiler: &dyn RootCompiler = &CapturingCompiler {
            tree: Arc::new(Unimock::new(())),
            root: "/repo".into(),
            resolution: Resolution::default(),
            postcss: None,
            watch_sources: Some(sources),
            read_states: None,
            side: side(),
            deferred_sources: None,
        };
        let error = compiler
            .watch_files(&BTreeSet::from([input.into()]), &FailedLookups::new())
            .unwrap_err();
        let CssError::Internal(InternalError::Provider { source }) = error else {
            panic!("watch cancellation must retain the source error");
        };
        assert!(matches!(
            source.downcast_ref::<SourceError>(),
            Some(SourceError::Cancelled { path }) if path == &Path::new("/repo").join(input)
        ));
    }
}

#[test]
fn required_dependency_source_mapping_keeps_projection_errors() {
    let sources = Unimock::new(SourceTreeMock::project.each_call(matching!(_)).answers(
        &|_, path| {
            Err(SourceError::Io {
                operation: "project",
                path: path.into(),
                source: io::Error::from(io::ErrorKind::PermissionDenied),
            })
        },
    ));
    let error = side()
        .physical_source(
            "node_modules/theme/tokens.css",
            &sources,
            Path::new("/repo"),
        )
        .unwrap_err();
    assert!(matches!(
        error,
        SourceError::Io { source, .. } if source.kind() == io::ErrorKind::PermissionDenied
    ));
}

#[test]
fn escaped_local_candidates_keep_only_the_written_repair_path() {
    let sources = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(Node {
                    identity: "/deps/theme/escaped.css".into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::Symlink,
                }))
            }),
    ));
    let compiler: &dyn RootCompiler = &CapturingCompiler {
        tree: Arc::new(Unimock::new(())),
        root: "/repo".into(),
        resolution: Resolution::default(),
        postcss: None,
        watch_sources: Some(sources),
        read_states: None,
        side: side(),
        deferred_sources: None,
    };
    let inputs = compiler
        .watch_files(
            &BTreeSet::from(["tokens.preferred.css".into()]),
            &FailedLookups::new(),
        )
        .unwrap();
    assert_eq!(
        inputs.files,
        BTreeSet::from(["tokens.preferred.css".into()])
    );
    assert_eq!(inputs.dependency_roots, BTreeMap::new());
}

#[test]
fn a_mapped_stylesheet_and_its_real_file_get_their_states_at_the_mapping() {
    const ALIAS: &str = "/repo/theme.css";
    const REAL: &str = "/repo/styles/theme.css";
    let sources = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(Node {
                    identity: REAL.into(),
                    kind: FileKind::File,
                    lexical_kind: FileKind::Symlink,
                }))
            }),
    ));
    let version = Arc::new(AtomicU64::new(1));
    let current = version.clone();
    let reads = Arc::new(ReadStates::new(Arc::new(Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let version = current.load(Ordering::Relaxed);
                Ok(Some(FileState::new("1:1", version, 100)))
            })),
    ))));
    let compiler: &dyn RootCompiler = &CapturingCompiler {
        tree: Arc::new(Unimock::new(())),
        root: "/repo".into(),
        resolution: Resolution::default(),
        postcss: None,
        watch_sources: Some(sources),
        read_states: Some(reads.clone()),
        side: side(),
        deferred_sources: None,
    };
    compiler
        .watch_files(&BTreeSet::from(["theme.css".into()]), &FailedLookups::new())
        .unwrap();
    for path in [ALIAS, REAL] {
        assert!(!reads.changed(Path::new(path)), "{path}");
    }
    version.store(2, Ordering::Relaxed);
    for path in [ALIAS, REAL] {
        assert!(reads.changed(Path::new(path)), "{path}");
    }
    assert!(reads.limited().is_empty());
    let limit = FailedLookups::from([("theme.css".into(), Some(LIMITED.into()))]);
    compiler
        .watch_files(&BTreeSet::from(["theme.css".into()]), &limit)
        .unwrap();
    let limited = [REAL, ALIAS].map(Path::new);
    assert!(reads.limited().iter().eq(limited));
}

/// The repository holds only `app/style.css`, with the source `css`.
fn failed_compile(css: &'static str, reads: Option<Arc<ReadStates>>) -> CssError {
    let project = |_: &Unimock, path: &Path| {
        let kind = [
            ("/repo", FileKind::Directory),
            ("/repo/app", FileKind::Directory),
            ("/repo/app/style.css", FileKind::File),
        ]
        .into_iter()
        .find_map(|(known, kind)| (path == Path::new(known)).then_some(kind));
        Ok(kind.map(|kind| Node {
            identity: path.into(),
            kind,
            lexical_kind: kind,
        }))
    };
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(project)),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                if path == Path::new("/repo/app/style.css") {
                    return Ok(css.into());
                }
                Err(SourceError::Io {
                    operation: "read",
                    path: path.into(),
                    source: io::Error::from(io::ErrorKind::NotFound),
                })
            })),
    )));
    let compiler: &dyn RootCompiler = &CapturingCompiler {
        tree: tree.clone(),
        root: "/repo".into(),
        resolution: Resolution::default(),
        postcss: None,
        watch_sources: reads.is_some().then_some(tree),
        read_states: reads,
        side: side(),
        deferred_sources: None,
    };
    let result = compiler.compile(&StylesheetRoot {
        path: "app/style.css".into(),
        vite_folder: None,
        stylesheets: vec!["app/style.css".into()],
        excluded: Default::default(),
        local_css: true,
        postcss: None,
    });
    result.err().expect("the stylesheet is invalid")
}

/// A Serve head gives the failure of `css` with `target`, and another compile gives no files.
fn assert_repaired_by(css: &'static str, target: &str) {
    let absent = FileStatesMock::state
        .each_call(matching!(_))
        .answers(&|_, _| Ok(None));
    let reads = Arc::new(ReadStates::new(Arc::new(Unimock::new(absent))));
    let error = failed_compile(css, Some(reads));
    let files = &error
        .lookups()
        .expect("a Serve head records them")
        .inputs
        .files;
    for file in ["app/style.css", target] {
        assert!(files.contains(file), "{file} for {css}: {files:?}");
    }
    assert!(failed_compile(css, None).lookups().is_none(), "{css}");
}

#[test]
fn a_failed_import_gives_serve_the_files_that_can_repair_it() {
    for (css, target) in [
        ("@import './new/gone.css';", "app/new/gone.css"),
        ("@import './folder';", "app/folder/package.json"),
        ("@import 'theme/x.css';", "node_modules/theme/x.css"),
        ("@import 'theme/x.css';", "app/package.json"),
        ("@import 'theme/x.css';", "package.json"),
    ] {
        assert_repaired_by(css, target);
    }
}

/// The lookup of an asset stops at the first folder that is missing.
#[test]
fn a_failed_asset_or_transform_gives_serve_the_files_that_can_repair_it() {
    for (css, target) in [
        (".a { background: url('./gone.svg') }", "app/gone.svg"),
        (".a { background: url('./new/gone.svg') }", "app/new"),
        (".a { color: red }}} {{{", "app/style.css"),
    ] {
        assert_repaired_by(css, target);
    }
}
