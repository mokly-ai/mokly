use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use axum::http::{HeaderMap, StatusCode};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::render_sources::{JavaScriptGeneration, RenderSource};
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::fixed;
use mokly_model::host_origin::HostOrigin;
use mokly_model::namespace::viewer;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_sidecar::pool::Pool;
use mokly_sidecar::pool_options::{Launch, PoolOptions};
use mokly_sidecar::process_clock::SystemClock;
use mokly_sidecar::workers::{SpawnFailure, Spawned, WorkerFactory};
use serde_json::Value;
use tokio::sync::broadcast::error::TryRecvError;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::application::Application;
use crate::backend::GraphDocuments;
use crate::comparison_support::history;
use crate::diagnostics::DiagnosticsMock;
use crate::error::ServerError;
use crate::evidence::Completion;
use crate::generated_routes;
use crate::host_origin::HostHeaders;
use crate::live_views::LiveViews;
use crate::publication::{Publications, SharedPublication};
use crate::publication_support::ready;
use crate::snapshot::{Projector, Snapshot, SnapshotFactory, SnapshotInput};
use crate::warnings::TracingWarnings;
use crate::work::Workers;

use super::catalogue_and_plans;

#[path = "live_reuse_tests.rs"]
mod live_reuse_tests;

const ROUTE: &str = "home/index.mobile.html";

struct NoWorker;

impl WorkerFactory for NoWorker {
    fn spawn(&self, _: &Launch) -> Result<Spawned, SpawnFailure> {
        panic!("a saved render must not start the live compiler")
    }
}

fn live_generation(
    title: &str,
    key: &'static str,
    render: impl Clause,
) -> Arc<dyn RenderGeneration> {
    let (mut catalogue, plans) = catalogue_and_plans(title);
    catalogue.javascript.generation = Some(JavaScriptGeneration {
        id: key.into(),
        ..Default::default()
    });
    catalogue.javascript.entries.insert(
        "home".into(),
        RenderSource {
            handle: "home".into(),
            ..Default::default()
        },
    );
    Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::generation_key
            .each_call(matching!())
            .returns(key.repeat(64)),
        render,
    )))
}

fn saved_render_error() -> GraphError {
    GraphError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Render,
            message: fixed!("the saved render failed").into(),
        },
    }
}

fn live_input(
    generation: &Arc<dyn RenderGeneration>,
    revision: u64,
    previous: Option<&Snapshot>,
) -> SnapshotInput {
    let config = ResolvedConfig {
        input: Default::default(),
        file: "mokly.config.json".into(),
        repo_root: ".".into(),
        modules: Default::default(),
        authored_inputs: Vec::new(),
        roots: Vec::new(),
    };
    let empty = Arc::new(Unimock::new(()));
    let warnings = Arc::new(TracingWarnings);
    let pool = Arc::new(Pool::new(
        Arc::new(NoWorker),
        Arc::new(SystemClock::new()),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: config.repo_root.clone(),
            version: "0.0.0".into(),
        },
        PoolOptions {
            size: std::num::NonZeroUsize::MIN,
            timeout_ms: None,
        },
    ));
    let live = LiveViews::prepare(&config, generation.as_ref(), pool, warnings.clone()).unwrap();
    assert!(live.is_some());
    let origin = "https://host.example".parse::<HostOrigin>().unwrap();
    let documents = GraphDocuments::new(generation.clone(), empty.clone(), warnings, empty)
        .with_host_origin(Some(HostHeaders::new(&origin).unwrap()))
        .with_live(None, live);
    let documents = match previous {
        Some(previous) => documents.with_replaced(previous),
        None => documents,
    };
    SnapshotInput {
        documents: Arc::new(documents),
        revision,
        config_path: config.file.to_str().unwrap().into(),
        base: None,
        assets: BTreeMap::new(),
    }
}

fn projector() -> Projector {
    Projector {
        deployment_id: "a".repeat(64),
        render_token: "b".repeat(64),
    }
}

fn live_snapshot() -> Arc<Snapshot> {
    let generation = live_generation(
        "Tour",
        "d",
        RenderGenerationMock::render
            .each_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(history()))
            .once()
            .then()
            .answers(&|_, _| Err(saved_render_error()))
            .once(),
    );
    let input = live_input(&generation, 1, None);
    assert!(input.documents.generated(ROUTE).unwrap().is_some());
    projector().create(generation, input).unwrap()
}

#[tokio::test]
async fn a_failed_saved_render_only_withdraws_its_live_marker() {
    let initial = live_snapshot();
    let mut shared = SharedPublication::new(initial.clone());
    shared.completed(&initial, ROUTE).unwrap();
    let before = shared.current();
    assert_eq!(before.index.revision, initial.index.revision + 1);
    assert!(before.completed.get(ROUTE) == Some(&Completion::Ready));
    assert_eq!(before.details["home"].views[0].usage, ready());

    shared.encoder = Arc::new(Unimock::new(()));
    let shared = Arc::new(shared);
    let mut events = shared.subscribe();
    let diagnostics = Arc::new(Unimock::new(
        DiagnosticsMock::failed
            .next_call(matching!(_))
            .answers(&|_, error| assert!(matches!(error, ServerError::Render { .. }), "{error:?}")),
    ));
    let app = Application::new(
        shared.clone(),
        Arc::new(Unimock::new(())),
        Arc::new(Workers::new(1, diagnostics.clone())),
        diagnostics,
    );
    let response = generated_routes::route(&app, &before, ROUTE, &HeaderMap::new(), false).await;
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let event = tokio::time::timeout(Duration::from_secs(5), events.updates.recv())
        .await
        .expect("the failed render must publish its withdrawal")
        .unwrap();
    app.publisher.close().await;
    let next = shared.current();
    assert_eq!(event.revision, before.index.revision + 1);
    assert_eq!(next.index.revision, event.revision);
    assert!(matches!(
        events.updates.try_recv(),
        Err(TryRecvError::Empty)
    ));
    assert!(Arc::ptr_eq(&next.generation, &before.generation));
    assert!(next.completed == before.completed);

    let index = viewer("index.json");
    let mut expected: Value =
        serde_json::from_slice(&before.files[&index].bytes_at(before.index.revision)).unwrap();
    expected["revision"] = Value::from(event.revision);
    let views = expected["screens"][0]["views"].as_array_mut().unwrap();
    let mobile = &mut views[0];
    assert_eq!(mobile["viewport"], "mobile");
    assert_eq!(
        mobile.as_object_mut().unwrap().remove("live"),
        Some(Value::Bool(true))
    );
    assert_eq!(views[1]["viewport"], "desktop");
    assert_eq!(views[1]["live"], true);
    let served: Value =
        serde_json::from_slice(&next.files[&index].bytes_at(next.index.revision)).unwrap();
    assert_eq!(served, expected);

    let path = viewer("entries/home.json");
    assert_eq!(
        next.details["home"].detail_id,
        before.details["home"].detail_id
    );
    assert!(Arc::ptr_eq(&next.details["home"], &before.details["home"]));
    assert_eq!(
        next.files[&path].bytes_at(before.index.revision),
        before.files[&path].bytes_at(before.index.revision)
    );
}
