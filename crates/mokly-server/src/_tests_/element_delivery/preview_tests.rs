//! Control renders serve their element maps as files in the preview bundle.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use std::thread;

use axum::Router;
use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use mokly_graph::types::{RenderGenerationMock, TemporaryDocument};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::namespace::{generated, viewer};
use mokly_model::routes;
use serde_json::{Value, json};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::clock::ClockMock;
use crate::delivery_support::{body, request, router};
use crate::preview::{MemoryPreviews, PreviewStore, PreviewStoreMock};
use crate::publication::FixedPublication;
use crate::publication_support::{snapshot, with_fixture_detail};

use super::support::{COMPONENT, COMPONENT_MAP, MAP, application, artifact, documents};

const MAP_PATH: &str = "elements.json";

fn preview_request(
    elements: Option<&[u8]>,
    previews: Arc<dyn PreviewStore>,
) -> (Router, Request<Body>) {
    let documents = documents(
        BTreeMap::new(),
        RenderGenerationMock::render_props
            .some_call(matching!((route, _) if *route == routes::view(COMPONENT, Viewport::Mobile, ColorScheme::Light)))
            .returns(Ok(TemporaryDocument {
                artifact: artifact(elements),
                closure: Default::default(),
            })),
    );
    let state = with_fixture_detail(&snapshot(0, documents), COMPONENT);
    let render = Request::builder()
        .method(Method::POST)
        .uri(format!("/{}", viewer("components/render")))
        .header("host", "127.0.0.1:4173")
        .header("origin", "http://127.0.0.1:4173")
        .header("x-mokly-render-token", &state.render_token)
        .header("content-type", "application/json")
        .body(Body::from(
            json!({
                "entryPath": COMPONENT,
                "viewport": "mobile",
                "colorScheme": "light",
                "revision": 1,
                "pageId": "b".repeat(32),
                "overrides": {"label": {"kind": "set", "value": "Edited"}}
            })
            .to_string(),
        ))
        .unwrap();
    let mut app = application(Arc::new(FixedPublication::new(state)), Unimock::new(()));
    app.previews = previews;
    (router(app), render)
}

fn clock() -> Arc<Unimock> {
    Arc::new(Unimock::new(
        ClockMock::milliseconds.each_call(matching!()).returns(0u64),
    ))
}

fn bundle_url(id: &str, path: &str) -> String {
    format!("/{}", viewer(&format!("components/renders/{id}/{path}")))
}

async fn render_result(app: &Router, render: Request<Body>) -> Value {
    let response = app.clone().oneshot(render).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_slice(&body(response).await).unwrap()
}

#[tokio::test]
async fn control_render_serves_the_temporary_map_from_its_bundle() {
    let previews = Arc::new(MemoryPreviews::new(clock(), "bundle".into()));
    let (app, render) = preview_request(Some(MAP), previews);
    let result = render_result(&app, render).await;
    let url = bundle_url(result["renderId"].as_str().unwrap(), MAP_PATH);
    let response = request(&app, Method::GET, &url, &[]).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response.headers()["content-type"],
        "application/json; charset=utf-8"
    );
    assert_eq!(response.headers()["cache-control"], "no-store");
    assert_eq!(response.headers()["x-content-type-options"], "nosniff");
    assert_eq!(body(response).await, MAP);
}

#[tokio::test]
async fn control_render_without_a_map_returns_not_found_at_the_map_url() {
    let previews = Arc::new(MemoryPreviews::new(clock(), "bundle".into()));
    let (app, render) = preview_request(None, previews);
    let result = render_result(&app, render).await;
    let url = bundle_url(result["renderId"].as_str().unwrap(), MAP_PATH);
    let response = request(&app, Method::GET, &url, &[]).await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert_eq!(result.get("elements"), None);
}

#[tokio::test]
async fn control_render_map_expires_and_unknown_ids_stay_not_found() {
    let expiry_clock = Arc::new(Unimock::new((
        ClockMock::milliseconds.next_call(matching!()).returns(0u64),
        ClockMock::milliseconds
            .next_call(matching!())
            .returns(299_999u64),
        ClockMock::milliseconds
            .next_call(matching!())
            .returns(300_000u64),
    )));
    let previews = Arc::new(MemoryPreviews::new(expiry_clock, "bundle".into()));
    let (app, render) = preview_request(Some(MAP), previews);
    let result = render_result(&app, render).await;
    let url = bundle_url(result["renderId"].as_str().unwrap(), MAP_PATH);
    let live = request(&app, Method::GET, &url, &[]).await;
    assert_eq!(live.status(), StatusCode::OK);
    let expired = request(&app, Method::GET, &url, &[]).await;
    assert_eq!(expired.status(), StatusCode::GONE);

    let foreign_previews = Arc::new(MemoryPreviews::new(clock(), "foreign bundle".into()));
    let (foreign_app, foreign_render) = preview_request(Some(MAP), foreign_previews);
    let foreign = render_result(&foreign_app, foreign_render).await;
    for id in ["malformed", foreign["renderId"].as_str().unwrap()] {
        let url = bundle_url(id, MAP_PATH);
        let response = request(&app, Method::GET, &url, &[]).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "id {id}");
    }
}

#[tokio::test]
async fn control_render_sends_the_bytes_prepared_off_the_request_thread() {
    let prepared = Arc::new(Mutex::new(None));
    let store = Arc::new(MemoryPreviews::new(clock(), "bundle".into()));
    let previews = Arc::new(Unimock::new((
        PreviewStoreMock::prepare
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new({
                let prepared = prepared.clone();
                let store = store.clone();
                move |_, preview, props, revision| {
                    let result = store.prepare(preview, props, revision)?;
                    *prepared.lock().unwrap() =
                        Some((thread::current().id(), result.response.clone()));
                    Ok(result)
                }
            })),
        PreviewStoreMock::insert
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, preview| store.insert(preview))),
    )));
    let (app, render) = preview_request(Some(MAP), previews);
    let response = app.oneshot(render).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let encoded = body(response).await;
    let (worker, prepared) = prepared.lock().unwrap().take().unwrap();
    assert_ne!(worker, thread::current().id());
    assert!(std::ptr::eq(encoded.as_ptr(), prepared.as_ptr()));
    assert_eq!(encoded.last(), Some(&b'\n'));
    let result: Value = serde_json::from_slice(&encoded).unwrap();
    let id = result["renderId"].as_str().unwrap();
    let document = generated(&routes::view(
        COMPONENT,
        Viewport::Mobile,
        ColorScheme::Light,
    ));
    assert_eq!(
        result,
        json!({
            "previewUrl": bundle_url(id, &document),
            "props": {"label": ["string", "Edited"]},
            "renderId": id,
            "revision": 1,
            "usage": {"instances": [], "ranges": [], "slots": [], "status": "ready"}
        })
    );
}

#[tokio::test]
async fn control_render_admits_the_view_and_map_at_their_exact_budget_limits() {
    let document_bytes = 80;
    let metadata_bytes = 402;
    let view_bytes = document_bytes + metadata_bytes;
    let map_bytes = MAP_PATH.len() + COMPONENT_MAP.len() + "application/json; charset=utf-8".len();
    let fixed_clock = clock();
    for (budget, map_status) in [
        (view_bytes + map_bytes, StatusCode::OK),
        (view_bytes + map_bytes - 1, StatusCode::NOT_FOUND),
        (view_bytes, StatusCode::NOT_FOUND),
    ] {
        let previews = Arc::new(MemoryPreviews::with_byte_limit(
            fixed_clock.clone(),
            "bundle".into(),
            budget,
        ));
        let (app, render) = preview_request(Some(COMPONENT_MAP), previews);
        let response = app.clone().oneshot(render).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK, "budget {budget}");
        let result: Value = serde_json::from_slice(&body(response).await).unwrap();
        let url = bundle_url(result["renderId"].as_str().unwrap(), MAP_PATH);
        let response = request(&app, Method::GET, &url, &[]).await;
        assert_eq!(response.status(), map_status, "budget {budget}");
        let url = result["previewUrl"].as_str().unwrap();
        let response = request(&app, Method::GET, url, &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "budget {budget}");
        assert_eq!(body(response).await, "<body></body>", "budget {budget}");
    }

    let budget = view_bytes - 1;
    let previews = Arc::new(MemoryPreviews::with_byte_limit(
        fixed_clock,
        "bundle".into(),
        budget,
    ));
    let (app, render) = preview_request(Some(COMPONENT_MAP), previews);
    let response = app.oneshot(render).await.unwrap();
    assert_eq!(
        response.status(),
        StatusCode::TOO_MANY_REQUESTS,
        "budget {budget}"
    );
}
