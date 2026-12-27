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

const LAYOUT: &str = "packages/local/layout.json";

#[test]
fn a_failed_request_marks_only_a_repeated_write_as_expected() {
    let answer = || {
        let sources = Unimock::new((
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: Path::new("/real")
                            .join(path.strip_prefix("/repo").unwrap_or(path)),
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
    let side = runtime.side(&config);
    for (digest, repeated) in [("last", false), ("before the edit", false), ("last", true)] {
        let error = RenderError::Sidecar {
            source: Error::Remote {
                code: RemoteCode::Request(RequestCode::BundleFailed),
                message: "broken".into(),
                lookups: None,
                changed_layouts: [(LAYOUT.into(), Some(digest.into()))].into(),
            },
        };
        settle_failure(
            &runtime,
            LayoutRequest::Bundle,
            &error,
            &side,
            Path::new("/repo"),
        );
        for folder in ["/repo", "/real"] {
            let file = Path::new(folder).join(LAYOUT);
            assert_eq!(states.expected(&file), repeated, "{file:?}");
        }
    }
}
