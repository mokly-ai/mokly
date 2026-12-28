//! Serve watches a file that something wrote during a failed plugin run, and sees that write.

use std::path::Path;
use std::sync::Arc;

use mokly_css::resolution::Resolution;
use mokly_css::types::StylesheetRoot;
use mokly_sidecar::error::Error;
use mokly_sidecar::failed_lookups::{FailedLookups, PostcssRepairs};
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_failure::PostcssFailure;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::postcss_support::processor;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler};

const WRITTEN_LATER: i128 = i64::MAX as i128;

#[test]
fn a_failed_plugin_gives_serve_each_file_and_the_change_of_one_that_was_written_since() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
            let read = |name: &str| (name.to_owned(), Some("1:1:2:3".to_owned()));
            Err(Error::Postcss {
                source: PostcssFailure::Plugins,
                repairs: Box::new(PostcssRepairs {
                    files: FailedLookups::from([read("rules.txt"), read("cache.txt")]),
                    ..PostcssRepairs::default()
                }),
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
    let lookups = error.lookups().expect("a Serve head records them");
    for (file, changed) in [("rules.txt", false), ("cache.txt", true)] {
        assert!(lookups.inputs.files.contains(file), "{file}");
        let path = Path::new("/repo").join(file);
        assert_eq!(lookups.reads.changed(&path), changed, "{file}");
    }
}
