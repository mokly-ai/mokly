//! Each kind of file, and a panic, prints its failure once, also when its client disconnects first.

use std::fs::File;
use std::io;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use mokly_html::diagnostic_code::Code;
use mokly_model::fixed;
use mokly_model::namespace::{generated, viewer};
use mokly_server::application::{Application, HttpApplication};
use mokly_server::asset_streams::TemporaryAssets;
use mokly_server::backend::GraphDocuments;
use mokly_server::clock::MonotonicClock;
use mokly_server::diagnostics::Diagnostics;
use mokly_server::error::{Result, ServerError};
use mokly_server::preview::MemoryPreviews;
use mokly_server::public_read::{OpenedFile, PublicReader};
use mokly_server::publication::SharedPublication;
use mokly_server::snapshot::{Projector, SnapshotFactory, SnapshotInput};
use mokly_server::warnings::TracingWarnings;
use mokly_server::work::{Work, Workers};
use serde_json::json;
use tokio::sync::{Notify, oneshot, watch};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use super::support::Harness;
use super::support::host_fixture::DOCUMENT;

const STYLESHEET: &str = "styles/card.css";
const ASSET: &str = "assets/css/opaque.svg";
const AUTHORED: &str = "specs/assets/public.svg";
/// A stylesheet that the catalogue does not have. Only a worker finds that out.
const ABSENT: &str = "styles/absent.css";

/// The log of the jobs and of the printed failures. The first job waits for a release. A failure
/// is a panic when `panics` is true.
#[derive(Default)]
struct Log {
    events: Mutex<Vec<&'static str>>,
    entered: Notify,
    release: Mutex<Option<oneshot::Receiver<()>>>,
    panics: bool,
}

impl Log {
    fn job(&self) {
        self.events.lock().unwrap().push("job");
        let release = self.release.lock().unwrap().take();
        if let Some(release) = release {
            self.entered.notify_one();
            release.blocking_recv().unwrap();
        }
    }
    fn failure(&self) -> GraphError {
        self.job();
        assert!(!self.panics, "a defect of the render");
        GraphError::Invalid {
            route: "home".into(),
            message: fixed!("the render failed").into(),
            code: Code::BuildInvalid,
        }
    }
}

impl Diagnostics for Log {
    fn failed(&self, _error: &ServerError) {
        self.events.lock().unwrap().push("printed failure");
    }
    fn accept_failed(&self, _error: &io::Error) {}
    fn accept_recovered(&self) {}
}

/// Opens a file that it cannot read.
struct Unreadable {
    log: Arc<Log>,
    directory: PathBuf,
}

impl PublicReader for Unreadable {
    fn open(&self, _path: &str) -> Option<OpenedFile> {
        self.log.job();
        Some(OpenedFile {
            file: File::create(self.directory.join("write-only")).unwrap(),
            length: 1,
            content_type: "image/svg+xml".into(),
        })
    }
    fn read(&self, _path: &str, _remaining: usize) -> Result<Option<mokly_server::assets::File>> {
        Ok(None)
    }
}

#[tokio::test]
async fn a_failure_prints_once_with_and_without_a_waiting_client() {
    let harness = Harness::new().await;
    let mut printed = Vec::new();
    for (kind, path, failed) in [
        ("document", generated(DOCUMENT), 500),
        ("stylesheet", generated(STYLESHEET), 500),
        ("generated asset", generated(ASSET), 500),
        ("authored file", format!("static/{AUTHORED}"), 500),
        ("preview", viewer("components/render"), 422),
        ("panic", generated(STYLESHEET), 500),
    ] {
        let (release, wait) = oneshot::channel();
        let log = Arc::new(Log {
            panics: kind == "panic",
            ..Log::default()
        });
        *log.release.lock().unwrap() = Some(wait);
        let work = Arc::new(Workers::new(1, log.clone()));
        let (app, _generation) = application(&harness, &log, work.clone());

        let request = tokio::spawn(status(app.clone(), path.clone()));
        log.entered.notified().await;
        request.abort();
        assert!(request.await.unwrap_err().is_cancelled(), "{kind}");
        release.send(()).unwrap();
        // The only worker takes this request after the job of the lost request.
        assert_eq!(status(app.clone(), generated(ABSENT)).await, 404, "{kind}");
        assert_eq!(status(app, path).await, failed, "{kind}");
        work.stop().await;
        printed.push((kind, log.events.lock().unwrap().clone()));
    }
    let once = ["job", "printed failure", "job", "printed failure"];
    assert_eq!(
        printed,
        [
            ("document", once.to_vec()),
            ("stylesheet", once.to_vec()),
            ("generated asset", once.to_vec()),
            ("authored file", once.to_vec()),
            ("preview", once.to_vec()),
            ("panic", once.to_vec()),
        ]
    );
    harness.close().await;
}

/// An application whose files of each kind fail, and the generation behind it.
fn application(
    harness: &Harness,
    log: &Arc<Log>,
    work: Arc<dyn Work>,
) -> (Arc<Application>, Arc<Unimock>) {
    let original = harness.generation.clone();
    let failure = || {
        let log = log.clone();
        move || log.failure()
    };
    let (document, stylesheet, asset, preview) = (failure(), failure(), failure(), failure());
    let generation = Arc::new(
        Unimock::new((
            RenderGenerationMock::plans
                .each_call(matching!())
                .returns(original.plans().clone()),
            RenderGenerationMock::catalogue
                .each_call(matching!())
                .returns(original.catalogue().clone()),
            RenderGenerationMock::generation_key
                .each_call(matching!())
                .returns(original.generation_key().to_owned()),
            RenderGenerationMock::resource_routes
                .each_call(matching!())
                .returns(vec![STYLESHEET.to_owned()]),
            RenderGenerationMock::check_cancelled
                .each_call(matching!())
                .answers(&|_| Ok(())),
            RenderGenerationMock::contains_public_file
                .each_call(matching!(_))
                .returns(true),
            RenderGenerationMock::render
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| Err(document()))),
            GeneratedResourcesMock::resource
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| Err(stylesheet()))),
            GeneratedResourcesMock::open_asset
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| Err(asset()))),
            RenderGenerationMock::render_props
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, _, _, _| Err(preview()))),
        ))
        .no_verify_in_drop(),
    );
    let public = Arc::new(Unreadable {
        log: log.clone(),
        directory: harness.root.path().to_owned(),
    });
    let snapshot = Projector {
        deployment_id: "a".repeat(64),
        render_token: "b".repeat(64),
    }
    .create(
        generation.clone(),
        SnapshotInput {
            documents: Arc::new(GraphDocuments::new(
                generation.clone(),
                public,
                Arc::new(TracingWarnings),
                Arc::new(TemporaryAssets),
            )),
            revision: 1,
            config_path: "mokly.config.json".into(),
            base: None,
            assets: harness.snapshot.generation.assets.clone(),
        },
    )
    .unwrap();
    let app = Application::new(
        Arc::new(SharedPublication::new(snapshot)),
        Arc::new(MemoryPreviews::new(
            Arc::new(MonotonicClock::default()),
            "disconnected-request".into(),
        )),
        work,
        log.clone(),
    );
    (Arc::new(app), generation)
}

/// Request the path through the router of `app`, without a connection.
async fn status(app: Arc<Application>, path: String) -> u16 {
    let request = Request::builder()
        .uri(format!("/{path}"))
        .header("host", "127.0.0.1:4173");
    let request = if path == viewer("components/render") {
        let body = json!({
            "entryPath": "home",
            "viewport": "mobile",
            "colorScheme": "light",
            "revision": 1,
            "pageId": "c".repeat(32),
            "overrides": {"label": {"kind": "set", "value": "Edited label"}}
        });
        request
            .method("POST")
            .header("origin", "http://127.0.0.1:4173")
            .header("content-type", "application/json")
            .header("x-mokly-render-token", "b".repeat(64))
            .body(Body::from(body.to_string()))
    } else {
        request.body(Body::empty())
    };
    app.router(watch::channel(false).1)
        .oneshot(request.unwrap())
        .await
        .unwrap()
        .status()
        .as_u16()
}
