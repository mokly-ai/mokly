//! A file that changed after a good plugin run read it starts the repair of a later failure.

use std::io::{self, Cursor};
use std::path::Path;
use std::sync::Arc;

use mokly_css::resolution::Resolution;
use mokly_css::types::StylesheetRoot;
use mokly_model::material::digest;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_sidecar::results::Css;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::stream::OpenedSource;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::PostCss;
use super::postcss_support::processor;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler};

/// The bytes of each file after the plugins passed. The other files of the reads are gone.
fn current(path: &Path) -> Result<&'static str, io::ErrorKind> {
    match path.strip_prefix("/repo").unwrap().to_str().unwrap() {
        "style.css" => Ok(".a {}"),
        "rules/same.txt" | "rules/twice.txt" => Ok("old"),
        "rules/saved.txt" => Ok("new"),
        "rules/part.txt" => Ok("old and new"),
        "rules/changed-part.txt" => Ok("new and old"),
        "rules/locked.txt" => Err(io::ErrorKind::PermissionDenied),
        _ => Err(io::ErrorKind::NotFound),
    }
}

fn whole(name: &str, text: &str) -> Read {
    Read::WholeFile {
        path: format!("/repo/rules/{name}.txt"),
        digest: digest(text.as_bytes()),
        identity: None,
    }
}

fn part(name: &str) -> Read {
    Read::ByteRange {
        path: format!("/repo/rules/{name}.txt"),
        digest: digest(b"old"),
        offset: 0,
        length: 3,
        requested: Some(3),
        identity: None,
    }
}

fn failed(path: &Path, source: io::ErrorKind) -> SourceError {
    SourceError::Io {
        operation: "read",
        path: path.into(),
        source: source.into(),
    }
}

fn tree() -> Unimock {
    Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let folder = ["/repo", "/repo/rules"].map(Path::new).contains(&path);
                if !folder && current(path) == Err(io::ErrorKind::NotFound) {
                    return Ok(None);
                }
                let kind = if folder {
                    FileKind::Directory
                } else {
                    FileKind::File
                };
                Ok(Some(Node {
                    identity: path.into(),
                    kind,
                    lexical_kind: kind,
                }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, path| match current(path) {
                Ok(text) => Ok(text.into()),
                Err(source) => Err(failed(path, source)),
            }),
        SourceTreeMock::digest_unretained
            .each_call(matching!(_))
            .answers(&|_, path| match current(path) {
                Ok(text) => Ok(digest(text.as_bytes())),
                Err(source) => Err(failed(path, source)),
            }),
        SourceTreeMock::open_stream
            .each_call(matching!(_))
            .answers(&|_, path| {
                let text = current(path).unwrap();
                Ok(Box::new(OpenedSource {
                    length: text.len() as u64,
                    reader: Box::new(Cursor::new(text)),
                }))
            }),
    ))
    .no_verify_in_drop()
}

/// The plugins pass, and the missing asset of their CSS fails the compile.
#[test]
fn a_rejected_result_gives_serve_the_change_of_each_file_that_its_plugins_read() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
            Ok(MethodResult::Css(Css {
                read_evidence: Evidence {
                    reads: vec![
                        whole("same", "old"),
                        whole("twice", "older"),
                        whole("twice", "old"),
                        whole("saved", "old"),
                        whole("deleted", "old"),
                        whole("locked", "old"),
                        part("part"),
                        part("changed-part"),
                    ],
                    ..Evidence::default()
                },
                unmapped_dependency_directories: None,
                text: ".a { background: url('./gone.svg') }".into(),
                dependencies: Vec::new(),
            }))
        }),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let states = Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers(&|_, path| {
                let gone = current(path) == Err(io::ErrorKind::NotFound);
                Ok((!gone).then(|| FileState::new("1:1", 2, 3)))
            }),
    );
    let tree = Arc::new(tree());
    let postcss = Arc::new(PostCss {
        inventory_tree: tree.clone(),
        ..processor(pool, tree.clone())
    });
    let compiler = CapturingCompiler {
        tree: tree.clone(),
        root: "/repo".into(),
        resolution: Resolution::default(),
        side: postcss.side.clone(),
        postcss: Some(postcss),
        watch_sources: Some(tree),
        read_states: Some(Arc::new(ReadStates::new(Arc::new(states)))),
        deferred_sources: None,
    };
    let result = compiler.compile(&StylesheetRoot {
        path: "style.css".into(),
        vite_folder: None,
        stylesheets: vec!["style.css".into()],
        excluded: Default::default(),
        local_css: true,
        postcss: Some("postcss.mjs".into()),
    });
    let error = result.err().expect("the asset is missing");
    let lookups = error.lookups().expect("a Serve head records them");
    for (name, changed) in [
        ("same", false),
        ("twice", false),
        ("saved", true),
        ("deleted", true),
        ("locked", false),
        ("part", false),
        ("changed-part", true),
    ] {
        let file = format!("rules/{name}.txt");
        assert!(lookups.inputs.files.contains(&file), "{file}");
        let path = Path::new("/repo").join(&file);
        assert_eq!(lookups.reads.changed(&path), changed, "{file}");
    }
}
