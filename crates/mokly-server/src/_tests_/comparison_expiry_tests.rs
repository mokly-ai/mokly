//! Real comparison routes recover collected selections with an injected server clock.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use axum::Router;
use axum::body::{Body, Bytes, to_bytes};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::axes::EntryKind;
use mokly_model::review::ReviewKind;
use tokio::sync::watch;
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::application::{Application, HttpApplication};
use crate::assets::File;
use crate::clock::ClockMock;
use crate::comparison_capture::SnapshotCapture;
use crate::comparison_store::{Comparisons, MemoryComparisons};
use crate::comparison_support::{accepted, snapshot};
use crate::entropy::EntropyMock;
use crate::publication::SharedPublication;

const SELECTED: &str = "/mokly-viewer/diffs/selection?path=sample";
/// Each viewer face: its delivered path, its copy inside a generation, and its bytes.
const FACES: [(&str, &str, &str); 2] = [
    (
        "mokly-viewer/fonts/Geist-Variable.woff2",
        "snapshots/mokly-viewer/fonts/Geist-Variable.woff2",
        "sans face",
    ),
    (
        "mokly-viewer/fonts/GeistMono-Variable.woff2",
        "snapshots/mokly-viewer/fonts/GeistMono-Variable.woff2",
        "mono face",
    ),
];

fn graph(document: &'static [u8], stylesheet: &'static [u8]) -> Arc<dyn RenderGeneration> {
    let artifact = Arc::new(Artifact {
        elements: None,
        bytes: document.into(),
        content_type: "text/html".into(),
        document: None,
        fragment: None,
    });
    Arc::new(Unimock::new((
        RenderGenerationMock::render
            .each_call(matching!("sample/index.mobile.html"))
            .answers_arc(Arc::new(move |_, _| Ok(artifact.clone())))
            .n_times(2),
        RenderGenerationMock::closure
            .each_call(matching!("sample/index.mobile.html"))
            .answers(&|_, _| {
                Ok(Closure {
                    edges: [("static/theme.css".into(), Vec::new())].into(),
                    ..Default::default()
                })
            })
            .n_times(2),
        RenderGenerationMock::resource_bytes
            .each_call(matching!("static/theme.css"))
            .answers_arc(Arc::new(move |_, _| Ok(Some(stylesheet.into()))))
            .n_times(2),
    )))
}

fn setup(kind: ReviewKind) -> (Router, Arc<MemoryComparisons>, Arc<AtomicU64>) {
    let mut input = accepted(
        graph(b"<p>Before</p>", b"p{color:red}"),
        graph(b"<p>After</p>", b"p{color:blue}"),
    );
    if kind == ReviewKind::Component {
        let result = &mut Arc::get_mut(&mut input).unwrap().result;
        result.entries[0].kind = EntryKind::Component;
        let entry = &mut result.review.entries[0];
        entry.kind = kind;
        entry.before.as_mut().unwrap().supplied_slots = Some(Vec::new());
        entry.after.as_mut().unwrap().supplied_slots = Some(Vec::new());
    }
    let mut published = (*snapshot(Some(input))).clone();
    Arc::make_mut(&mut published.generation)
        .assets
        .extend(FACES.map(|(path, _, bytes)| {
            (
                path.to_owned(),
                File {
                    bytes: bytes.into(),
                    content_type: "font/woff2".into(),
                },
            )
        }));
    let publications = Arc::new(SharedPublication::new(Arc::new(published)));
    let now = Arc::new(AtomicU64::new(0));
    let observed = now.clone();
    let serial = AtomicU64::new(0);
    let store = Arc::new(MemoryComparisons::new(
        Arc::new(Unimock::new(
            ClockMock::milliseconds
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| observed.load(Ordering::SeqCst))),
        )),
        Arc::new(Unimock::new(
            EntropyMock::secret
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    format!("{:032x}", serial.fetch_add(1, Ordering::SeqCst)).repeat(2)
                }))
                .n_times(2),
        )),
        Arc::new(SnapshotCapture),
        publications.clone(),
        Arc::new(Unimock::new(())),
    ));
    let mut app = Application::new(
        publications,
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
    );
    app.comparisons = Some(store.clone());
    (Arc::new(app).router(watch::channel(false).1), store, now)
}

async fn request(router: &Router, method: Method, uri: &str, cache: &str) -> Response {
    let response = router
        .clone()
        .oneshot(
            Request::builder()
                .method(method)
                .uri(uri)
                .header("host", "127.0.0.1:4173")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.headers()["cache-control"], cache);
    assert_eq!(response.headers()["x-content-type-options"], "nosniff");
    response
}

async fn select(router: &Router) -> String {
    let response = request(router, Method::GET, SELECTED, "no-store").await;
    assert_eq!(response.status(), StatusCode::FOUND);
    response.headers()["location"].to_str().unwrap().to_owned()
}

/// Read a selection's root and documents, which must hold its captured bytes.
async fn read_selection(router: &Router, url: &str) -> Vec<Bytes> {
    let response = request(router, Method::GET, url, "no-store").await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert!(
        to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap()
            .is_empty()
    );
    let directory = url;
    assert!(directory.ends_with('/'));
    let mut documents = Vec::new();
    for (side, document, stylesheet) in [
        ("before", "<p>Before</p>", "p{color:red}"),
        ("after", "<p>After</p>", "p{color:blue}"),
    ] {
        for (path, expected) in [
            ("mokly-generated/sample/index.mobile.html", document),
            ("theme.css", stylesheet),
        ] {
            let response = request(
                router,
                Method::GET,
                &format!("{directory}snapshots/{side}/{path}"),
                "private, max-age=31536000, immutable",
            )
            .await;
            assert_eq!(response.status(), StatusCode::OK);
            let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            assert_eq!(bytes, expected);
            documents.push(bytes);
        }
    }
    for (_, copy, expected) in FACES {
        let response = request(
            router,
            Method::GET,
            &format!("{directory}{copy}"),
            "private, max-age=31536000, immutable",
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()["content-type"], "font/woff2");
        let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        assert_eq!(bytes, expected);
    }
    documents
}

/// Each face copy of a generation that the store does not hold answers 404.
async fn faces_missing(router: &Router, directory: &str) {
    for (_, copy, _) in FACES {
        let response = request(
            router,
            Method::GET,
            &format!("{directory}{copy}"),
            "no-store",
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}

async fn idle_recovery(kind: ReviewKind) {
    let (router, store, now) = setup(kind);
    faces_missing(
        &router,
        &format!("/mokly-viewer/diffs/generations/{}/", "f".repeat(64)),
    )
    .await;
    let original = select(&router).await;
    let documents = read_selection(&router, &original).await;
    now.store(59_999, Ordering::SeqCst);
    store.collect();
    assert_eq!(store.state.lock().unwrap().bundles.len(), 1);
    let head = request(&router, Method::HEAD, &original, "no-store").await;
    assert_eq!(head.status(), StatusCode::NO_CONTENT);
    assert!(
        to_bytes(head.into_body(), usize::MAX)
            .await
            .unwrap()
            .is_empty()
    );
    now.store(119_998, Ordering::SeqCst);
    store.collect();
    assert_eq!(store.state.lock().unwrap().bundles.len(), 1);
    assert_eq!(store.state.lock().unwrap().selections.len(), 1);
    now.store(119_999, Ordering::SeqCst);
    store.collect();
    assert!(store.state.lock().unwrap().bundles.is_empty());
    assert!(store.state.lock().unwrap().selections.is_empty());
    let expired = request(&router, Method::HEAD, &original, "no-store").await;
    assert_eq!(expired.status(), StatusCode::NOT_FOUND);
    assert!(
        to_bytes(expired.into_body(), usize::MAX)
            .await
            .unwrap()
            .is_empty()
    );
    faces_missing(&router, &original).await;
    let replacement = select(&router).await;
    assert_ne!(replacement, original);
    assert_eq!(read_selection(&router, &replacement).await, documents);
    store.stop().await;
}

#[tokio::test]
async fn idle_screen_comparison_renews_then_recovers_after_collection() {
    idle_recovery(ReviewKind::Screen).await;
}

#[tokio::test]
async fn idle_component_comparison_renews_then_recovers_after_collection() {
    idle_recovery(ReviewKind::Component).await;
}
