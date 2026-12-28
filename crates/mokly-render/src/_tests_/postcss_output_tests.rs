//! A file that a failed plugin run also writes starts no attempt.

use std::path::Path;
use std::sync::Arc;

use mokly_css::resolution::Resolution;
use mokly_css::types::StylesheetRoot;
use mokly_sidecar::error::Error;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_failure::PostcssFailure;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::postcss_support::processor;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler};

const WRITTEN_LATER: i128 = i64::MAX as i128;

#[test]
fn a_failed_plugin_gives_serve_no_file_that_the_attempt_wrote() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
            let read = |name: &str| (name.to_owned(), Some("1:1:2:3".to_owned()));
            Err(Error::Postcss {
                source: PostcssFailure::Plugins,
                lookups: Some(FailedLookups::from([read("rules.txt"), read("cache.txt")])),
            })
        }),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let states = Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers(&|_, path| {
                let written = path == Path::new("/repo/cache.txt");
                let modified = if written { WRITTEN_LATER } else { 3 };
                Ok(Some(FileState::new("1:1", 2, modified)))
            }),
    );
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let folder = path == Path::new("/repo");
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
            .answers(&|_, _| Ok(".a {}".into())),
    )));
    let postcss = Arc::new(processor(pool, tree.clone()));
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
    let result = RootCompiler::compile(
        &compiler,
        &StylesheetRoot {
            path: "style.css".into(),
            vite_folder: None,
            stylesheets: vec!["style.css".into()],
            excluded: Default::default(),
            local_css: true,
            postcss: Some("postcss.mjs".into()),
        },
    );
    let error = result.err().expect("the plugin fails");
    let files = &error
        .lookups()
        .expect("a Serve head records them")
        .inputs
        .files;
    assert!(files.contains("rules.txt"), "{files:?}");
    assert!(!files.contains("cache.txt"), "{files:?}");
}
