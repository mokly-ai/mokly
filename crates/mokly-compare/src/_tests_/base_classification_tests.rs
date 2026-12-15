//! Failures stay typed on each side of the base preparation split.

use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_git::identity::ObjectId;
use unimock::{MockFn, Unimock, matching};

use crate::base_render::{
    BasePreparationError, BaseProviderMock, BaseSourceFactoryMock, Changes, HistoricalSources,
    PreparedBase,
};
use crate::base_retention::{BaseRetentionRequest, KeptBase};
use crate::base_selection::PinnedBase;
use crate::comparison_types::ComparisonMock;
use crate::error::Error;
use crate::source_failures::SourceFailuresMock;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phase {
    AdoptSources,
    CreateSources,
    Prepare,
    PrepareSource,
    Capture,
    CaptureSource,
    Keep,
}

#[test]
fn base_split_preserves_failure_precedence_and_releases_failed_retention() {
    for (phase, expected_calls) in [
        (Phase::AdoptSources, &["adopt"][..]),
        (Phase::CreateSources, &["adopt", "create"]),
        (Phase::Prepare, &["adopt", "create", "prepare", "failure"]),
        (
            Phase::PrepareSource,
            &["adopt", "create", "prepare", "failure"],
        ),
        (
            Phase::Capture,
            &[
                "adopt", "create", "prepare", "failure", "capture", "failure",
            ],
        ),
        (
            Phase::CaptureSource,
            &[
                "adopt", "create", "prepare", "failure", "capture", "failure",
            ],
        ),
        (
            Phase::Keep,
            &[
                "adopt", "create", "prepare", "failure", "capture", "failure", "keep", "release",
            ],
        ),
    ] {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let failed_source = Arc::new(Error::UnsupportedManager);
        let base = changes(phase, &calls, &failed_source);
        let config = ResolvedConfig {
            input: Config::default(),
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: vec![],
            roots: vec![],
        };
        let selected = PinnedBase {
            reference: "base".into(),
            commit: ObjectId::parse(&"a".repeat(40)).unwrap(),
            repository: Arc::new(Unimock::new(())),
        };
        let head = Unimock::new(());
        let request = BaseRetentionRequest {
            selected: &selected,
            working_config: &config,
            head: &head,
            install_scripts: false,
        };
        let error = base
            .prepare_base(&request)
            .and_then(|prepared| base.capture_and_keep(&request, prepared))
            .err()
            .unwrap();
        match (phase, error) {
            (Phase::AdoptSources | Phase::CreateSources, Error::CommandUnavailable) => {}
            (
                phase,
                Error::Base {
                    commit,
                    scripts_off,
                    source,
                },
            ) => {
                assert_eq!(commit, "a".repeat(40));
                assert!(scripts_off, "{phase:?}");
                match phase {
                    Phase::PrepareSource | Phase::CaptureSource => assert!(
                        matches!(*source, Error::SourceFailure { source } if Arc::ptr_eq(&source, &failed_source)),
                        "{phase:?}"
                    ),
                    Phase::Prepare | Phase::Capture => assert!(matches!(*source, Error::Cancelled)),
                    Phase::Keep => assert!(matches!(*source, Error::InstallTimeout)),
                    _ => panic!("source setup should return its error directly"),
                }
            }
            (_, error) => panic!("wrong error for {phase:?}: {error}"),
        }
        assert_eq!(*calls.lock().unwrap(), expected_calls, "{phase:?}");
    }
}

fn changes(
    phase: Phase,
    calls: &Arc<Mutex<Vec<&'static str>>>,
    failed_source: &Arc<Error>,
) -> Changes {
    let failed_source = failed_source.clone();
    let failure_calls = calls.clone();
    let failures = Arc::new(
        Unimock::new(
            SourceFailuresMock::failure
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    let mut calls = failure_calls.lock().unwrap();
                    let during_capture = calls.contains(&"capture");
                    calls.push("failure");
                    (phase == Phase::PrepareSource
                        || phase == Phase::CaptureSource && during_capture)
                        .then(|| failed_source.clone())
                }))
                .at_least_times(0),
        )
        .no_verify_in_drop(),
    );
    let create_calls = calls.clone();
    let sources = Unimock::new(
        BaseSourceFactoryMock::create
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, _, _| {
                create_calls.lock().unwrap().push("create");
                if phase == Phase::CreateSources {
                    return Err(Error::CommandUnavailable);
                }
                Ok(HistoricalSources {
                    failures: failures.clone(),
                    tree: Arc::new(Unimock::new(())),
                    sources: Arc::new(Unimock::new(())),
                })
            }))
            .at_least_times(0),
    );
    let adopted = calls.clone();
    let prepared = calls.clone();
    let kept = calls.clone();
    let released = calls.clone();
    let tried = Arc::new(Mutex::new(None::<Arc<KeptBase>>));
    let requested = tried.clone();
    let provider = Unimock::new((
        BaseProviderMock::historical_sources
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                adopted.lock().unwrap().push("adopt");
                if phase == Phase::AdoptSources {
                    Err(Error::CommandUnavailable)
                } else {
                    Ok(None)
                }
            })),
        BaseProviderMock::prepare
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                prepared.lock().unwrap().push("prepare");
                if matches!(phase, Phase::Prepare | Phase::PrepareSource) {
                    return Err(BasePreparationError::new(true, Error::Cancelled));
                }
                Ok(PreparedBase {
                    prefetch: None,
                    generation: Arc::new(Unimock::new(())),
                    scripts_off: true,
                    freshness: None,
                })
            }))
            .at_least_times(0),
        BaseProviderMock::keep
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, base| {
                kept.lock().unwrap().push("keep");
                *requested.lock().unwrap() = Some(base);
                Err(Error::InstallTimeout)
            }))
            .at_least_times(0),
        BaseProviderMock::release
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, base| {
                released.lock().unwrap().push("release");
                assert!(Arc::ptr_eq(tried.lock().unwrap().as_ref().unwrap(), base));
            }))
            .at_least_times(0),
    ));
    let captured = calls.clone();
    let comparison = Unimock::new(
        ComparisonMock::capture_base
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, generation| {
                captured.lock().unwrap().push("capture");
                if matches!(phase, Phase::Capture | Phase::CaptureSource) {
                    Err(Error::Cancelled)
                } else {
                    Ok(generation)
                }
            }))
            .at_least_times(0),
    );
    Changes {
        lookup: Arc::new(Unimock::new(())),
        pinned: None,
        sources: Arc::new(sources.no_verify_in_drop()),
        provider: Arc::new(provider.no_verify_in_drop()),
        comparison: Arc::new(comparison.no_verify_in_drop()),
        steps: Arc::new(Unimock::new(())),
    }
}
