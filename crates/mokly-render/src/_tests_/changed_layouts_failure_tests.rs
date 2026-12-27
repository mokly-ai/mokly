//! A failed Vite request marks the files that a plugin wrote again, so their events start nothing.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::{LayoutRequest, settle_failure};
use crate::error::RenderError;
use crate::runtime::Runtime;

/// Whether each file of `files` is expected after each failure that gives a digest of `name`. The
/// disk holds the digest `last` for every file.
fn failures(name: &str, files: [&str; 2]) -> [(&'static str, [bool; 2]); 3] {
    let answer = || {
        let sources = Unimock::new((
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: Path::new("/real").join(
                            path.strip_prefix("/repo")
                                .or_else(|_| path.strip_prefix("/"))
                                .unwrap_or(path),
                        ),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }))
                }),
            SourceTreeMock::digest_unretained
                .each_call(matching!(_))
                .answers(&|_, _| Ok("last".into())),
        ));
        Arc::new(sources.no_verify_in_drop())
    };
    let state = FileStatesMock::state
        .each_call(matching!(_))
        .answers(&|_, _| Ok(Some(FileState::new("1:1", 4, 100))));
    let state = Unimock::new(state).no_verify_in_drop();
    let states = Arc::new(ReadStates::new(Arc::new(state)));
    let mut runtime = Runtime::new(
        answer(),
        answer(),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    )
    .with_layout_rebuilds();
    runtime.read_states = Some(states.clone());
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: vec![],
        roots: vec![],
    };
    let mut side = runtime.side(&config);
    side.dependency_roots = vec!["/install/node_modules".into()];
    ["last", "before the edit", "last"].map(|digest| {
        let error = RenderError::Sidecar {
            source: Error::Remote {
                code: RemoteCode::Request(RequestCode::BundleFailed),
                message: "broken".into(),
                lookups: None,
                changed_layouts: [(name.into(), Some(digest.into()))].into(),
            },
        };
        let request = LayoutRequest::Bundle;
        settle_failure(&runtime, request, &error, &side, &config.repo_root);
        (digest, files.map(|file| states.expected(Path::new(file))))
    })
}

const REPEATED: [(&str, [bool; 2]); 3] = [
    ("last", [false; 2]),
    ("before the edit", [false; 2]),
    ("last", [true; 2]),
];

#[test]
fn a_failed_request_marks_only_a_repeated_write_as_expected() {
    let file = "packages/local/layout.json";
    let places = [
        "/repo/packages/local/layout.json",
        "/real/packages/local/layout.json",
    ];
    assert_eq!(failures(file, places), REPEATED);
}

#[test]
fn a_failed_request_marks_a_file_of_an_installation_at_each_watched_path() {
    let file = "node_modules/.mokly-roots/installed/node_modules/local/helper.js";
    let places = [
        "/install/node_modules/local/helper.js",
        "/real/install/node_modules/local/helper.js",
    ];
    assert_eq!(failures(file, places), REPEATED);
}
