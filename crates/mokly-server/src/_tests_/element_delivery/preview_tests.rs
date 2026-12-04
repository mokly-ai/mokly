//! Control renders deliver prepared map bytes beside the validated props and usage.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use std::thread;

use axum::Router;
use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use mokly_graph::types::{RenderGenerationMock, TemporaryDocument};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::namespace::viewer;
use mokly_model::routes;
use serde_json::{Value, json};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::clock::ClockMock;
use crate::delivery_support::{body, request, router};
use crate::preview::{MemoryPreviews, PreviewStore, PreviewStoreMock};
use crate::publication::FixedPublication;
use crate::publication_support::snapshot;

use super::support::{COMPONENT, COMPONENT_MAP, MAP, application, artifact, documents};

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
    let state = snapshot(0, documents);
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

#[tokio::test]
async fn control_render_carries_the_temporary_map_as_an_object_or_null() {
    let map: Value = serde_json::from_slice(MAP).unwrap();
    for (elements, expected) in [(Some(MAP), map), (None, Value::Null)] {
        let previews = Arc::new(MemoryPreviews::new(clock(), "bundle".into()));
        let (app, render) = preview_request(elements, previews);
        let response = app.oneshot(render).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let result: Value = serde_json::from_slice(&body(response).await).unwrap();
        assert_eq!(result.get("elements"), Some(&expected));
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
    let inline = encoded.strip_prefix(b"{\"elements\":").unwrap();
    let rest = inline
        .strip_prefix(MAP.strip_suffix(b"\n").unwrap())
        .unwrap();
    assert_eq!(rest.first(), Some(&b','));
}

#[tokio::test]
async fn control_render_admits_the_view_and_map_at_their_exact_budget_limits() {
    let map = serde_json::from_slice(COMPONENT_MAP).unwrap();
    let fixed_clock = clock();
    for (budget, elements) in [
        (629, map),         // 80 file bytes + 549 response bytes with the map.
        (628, Value::Null), // 80 + 549 - 1.
        (498, Value::Null), // 80 file bytes + 418 response bytes without the map.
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
        assert_eq!(result.get("elements"), Some(&elements), "budget {budget}");
        let url = result["previewUrl"].as_str().unwrap();
        let response = request(&app, Method::GET, url, &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "budget {budget}");
        assert_eq!(body(response).await, "<body></body>", "budget {budget}");
    }

    let budget = 497; // 80 + 418 - 1.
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
