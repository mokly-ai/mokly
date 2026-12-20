//! The factory configures heap growth before starting a sidecar.

use std::ffi::OsStr;
use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_model::message_text::MessageText;
use mokly_platform::error;
use mokly_platform::processes::ProcessGroupsMock;
use mokly_sidecar::error::{Error, InternalError};
use mokly_sidecar::pool_options::Launch;
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::process_factory::NodeFactory;
use mokly_sidecar::process_memory::SystemMemory;
use mokly_sidecar::workers::{Diagnostics, SpawnFailure, WorkerFactory};
use unimock::{MockFn, Unimock, matching};

struct Quiet;

impl Diagnostics for Quiet {
    fn emit(&self, _: &MessageText) {}
}

#[test]
fn only_an_enabled_factory_requests_heap_growth_in_the_child_environment() {
    let repository = tempfile::tempdir().unwrap();
    let entry = repository.path().join("sidecar.mjs");
    fs::write(&entry, "").unwrap();
    let launch = Launch {
        capture_durability: false,
        node: "node".into(),
        entry,
        repository: repository.path().to_owned(),
        version: "test".into(),
    };

    for (enabled, expected) in [(false, None), (true, Some("50"))] {
        let groups = Unimock::new(
            ProcessGroupsMock::configure
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, command| {
                    let value = command
                        .get_envs()
                        .find(|(name, _)| name.eq_ignore_ascii_case("MOKLY_HEAP_GROWTH_PERCENT"))
                        .and_then(|(_, value)| value);
                    assert_eq!(
                        value,
                        expected.map(OsStr::new),
                        "heap growth enabled: {enabled}"
                    );
                    Err(error::Error::Locked {
                        path: "stop-before-spawn".into(),
                    })
                })),
        );
        let mut factory = NodeFactory::new(
            Arc::new(groups),
            Arc::new(SystemClock::new()),
            Arc::new(Quiet),
            Arc::new(SystemMemory),
        );
        if enabled {
            factory = factory.with_heap_growth(true);
        }
        let result = factory.spawn(&launch);
        assert!(matches!(
            result,
            Err(SpawnFailure::NotStarted(Error::Internal(InternalError::Platform {
                source: error::Error::Locked { path },
            }))) if path == Path::new("stop-before-spawn")
        ));
    }
}
