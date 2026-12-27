//! Historical preparation retains only dependency warnings and respects cancellation.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_compare::base_render::{
    BasePreparationError, BasePreparationResult, BaseProvider, BaseProviderMock, BaseRequest,
    HistoricalSources, PreparedBase,
};
use mokly_compare::error::Error;
use mokly_git::identity::ObjectId;
use mokly_graph::error::GraphError;
use mokly_graph::prefetch::{PrefetchGuard, PrefetchMock};
use mokly_graph::stylesheet_text::KeptStylesheet;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::public_metadata::ChangesStatus;
use mokly_server::changes::ChangeProgressMock;
use unimock::{MockFn, Unimock, matching};

use crate::serve_changes_base::AttemptBase;
use crate::warning_support::{catalogue, config, warning};

#[test]
fn base_preparation_retains_dependency_warnings_and_never_composes_a_view() {
    for active in [true, false] {
        let joined = Arc::new(AtomicBool::new(false));
        let stopped = joined.clone();
        let prefetch = Unimock::new(
            PrefetchMock::cancel_and_join
                .next_call(matching!())
                .answers_arc(Arc::new(move |_| stopped.store(true, Ordering::SeqCst))),
        );
        let mut dependency = warning("Uses current dependencies.");
        dependency.code = "base-dependencies";
        dependency.subject = WarningSubject::Configuration("mokly.config.json".into());
        let records = vec![dependency.clone(), warning("Historical author warning.")];
        let graph = Unimock::new(
            RenderGenerationMock::catalogue
                .next_call(matching!())
                .returns(catalogue(records)),
        );
        let graph: Arc<dyn RenderGeneration> = Arc::new(graph);
        let warnings = Arc::new(Mutex::new(Vec::new()));
        let result = prepare_base(
            PreparedBase {
                prefetch: Some(PrefetchGuard::new(Arc::new(prefetch.clone()))),
                generation: graph,
                scripts_off: true,
                freshness: None,
            },
            active,
            warnings.clone(),
        );
        assert_eq!(*warnings.lock().unwrap(), [dependency]);
        assert_eq!(
            joined.load(Ordering::SeqCst),
            !active,
            "a cancelled preparation joins early work; an active preparation passes its guard to capture"
        );
        if active {
            assert!(result.is_ok());
            assert!(result.unwrap().scripts_off);
        } else {
            assert!(matches!(result, Err(error)
                if error.scripts_off && matches!(*error.source, Error::Cancelled)));
        }
        assert!(joined.load(Ordering::SeqCst));
    }
}

#[test]
fn base_preparation_forwards_the_kept_stylesheet_buffer_and_digest() {
    const ROUTE: &str = "styles/a.css";
    const DIGEST: &str = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    let encoded: Arc<[u8]> = Arc::from([0x78, 0x01, 0x03, 0, 0, 0, 0, 0x01]);
    let graph = Unimock::new((
        RenderGenerationMock::catalogue
            .next_call(matching!())
            .returns(catalogue(Vec::new())),
        RenderGenerationMock::kept_stylesheet
            .some_call(matching!((route) if *route == ROUTE))
            .returns(Some(KeptStylesheet {
                digest: DIGEST.into(),
                encoded: encoded.clone(),
            })),
    ));
    let prepared = prepare_base(
        PreparedBase {
            prefetch: None,
            generation: Arc::new(graph),
            scripts_off: false,
            freshness: None,
        },
        true,
        Arc::new(Mutex::new(Vec::new())),
    )
    .unwrap();

    let kept = prepared.generation.kept_stylesheet(ROUTE);
    assert_eq!(
        kept.as_ref().map(|stylesheet| stylesheet.digest.as_str()),
        Some(DIGEST)
    );
    assert!(Arc::ptr_eq(&kept.unwrap().encoded, &encoded));
}

fn prepare_base(
    prepared: PreparedBase,
    active: bool,
    warnings: Arc<Mutex<Vec<Warning>>>,
) -> BasePreparationResult {
    let progress = Unimock::new(
        ChangeProgressMock::status
            .next_call(matching!(ChangesStatus::Pending))
            .returns(Ok(active)),
    );
    prepare_result(Ok(prepared), progress, warnings)
}

fn prepare_result(
    prepared: BasePreparationResult,
    progress: Unimock,
    warnings: Arc<Mutex<Vec<Warning>>>,
) -> BasePreparationResult {
    let inner = Unimock::new(
        BaseProviderMock::prepare
            .next_call(matching!(_))
            .returns(prepared),
    );
    let provider = AttemptBase {
        warnings,
        inner: Arc::new(inner),
        progress: Arc::new(progress),
    };
    let config = config();
    provider.prepare(&BaseRequest {
        head: &Unimock::new(()),
        working_config: &config,
        repository: Arc::new(Unimock::new(())),
        commit: ObjectId::parse(&"a".repeat(40)).unwrap(),
        install_scripts: false,
        sources: HistoricalSources {
            failures: Arc::new(Unimock::new(())),
            tree: Arc::new(Unimock::new(())),
            sources: Arc::new(Unimock::new(())),
        },
        steps: Arc::new(Unimock::new(())),
    })
}

#[test]
fn failed_graph_preparation_retains_only_its_dependency_warning() {
    let mut dependency = warning("Uses current dependencies.");
    dependency.code = "base-dependencies";
    dependency.subject = WarningSubject::Configuration("mokly.config.json".into());
    let inner = Unimock::new(
        BaseProviderMock::prepare
            .next_call(matching!(_))
            .returns(Err(BasePreparationError::new(
                false,
                Error::Graph {
                    source: GraphError::Attempt {
                        failures: vec![],
                        warnings: vec![dependency.clone(), warning("Historical composition.")],
                    },
                },
            ))),
    );
    let warnings = Arc::new(Mutex::new(Vec::new()));
    let provider: &dyn BaseProvider = &AttemptBase {
        warnings: warnings.clone(),
        inner: Arc::new(inner),
        progress: Arc::new(Unimock::new(())),
    };
    let config = config();
    let result = provider.prepare(&BaseRequest {
        head: &Unimock::new(()),
        working_config: &config,
        repository: Arc::new(Unimock::new(())),
        commit: ObjectId::parse(&"a".repeat(40)).unwrap(),
        install_scripts: false,
        sources: HistoricalSources {
            failures: Arc::new(Unimock::new(())),
            tree: Arc::new(Unimock::new(())),
            sources: Arc::new(Unimock::new(())),
        },
        steps: Arc::new(Unimock::new(())),
    });
    assert!(matches!(result, Err(error) if matches!(*error.source, Error::Graph { .. })));
    assert_eq!(*warnings.lock().unwrap(), [dependency]);
}

#[test]
fn failed_preparation_retains_the_dependency_warning_that_came_before_it() {
    let mut dependency = warning("Uses current dependencies.");
    dependency.code = "base-dependencies";
    dependency.subject = WarningSubject::Configuration("mokly.config.json".into());
    let failure = BasePreparationError {
        warnings: vec![dependency.clone()],
        ..BasePreparationError::new(false, Error::UnsupportedManager)
    };
    let warnings = Arc::new(Mutex::new(Vec::new()));
    let result = prepare_result(Err(failure), Unimock::new(()), warnings.clone());
    assert!(matches!(result, Err(error) if matches!(*error.source, Error::UnsupportedManager)));
    assert_eq!(*warnings.lock().unwrap(), [dependency]);
}
