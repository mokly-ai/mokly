//! Control renders serialize the temporary view's map beside its props and usage.

use std::collections::BTreeMap;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use mokly_graph::types::{RenderGenerationMock, TemporaryDocument};
use mokly_model::namespace::viewer;
use serde_json::{Value, json};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::clock::ClockMock;
use crate::delivery_support::{body, router};
use crate::preview::MemoryPreviews;
use crate::publication::FixedPublication;
use crate::publication_support::snapshot;

use super::support::{MAP, application, artifact, documents};

#[tokio::test]
async fn control_render_carries_the_temporary_map_as_an_object_or_null() {
    let map: Value = serde_json::from_slice(MAP).unwrap();
    for (elements, expected) in [(Some(MAP), map), (None, Value::Null)] {
        let documents = documents(
            BTreeMap::new(),
            RenderGenerationMock::render_props
                .some_call(matching!("components/action/index.mobile.html", _))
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
            .body(Body::from(json!({"entryPath":"components/action","viewport":"mobile","colorScheme":"light","revision":1,"pageId":"b".repeat(32),"overrides":{"label":{"kind":"set","value":"Edited"}}}).to_string()))
            .unwrap();
        let mut app = application(Arc::new(FixedPublication::new(state)), Unimock::new(()));
        let clock = Unimock::new(ClockMock::milliseconds.some_call(matching!()).returns(0u64));
        app.previews = Arc::new(MemoryPreviews::new(Arc::new(clock), "bundle".into()));
        let response = router(app).oneshot(render).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let result: Value = serde_json::from_slice(&body(response).await).unwrap();
        assert_eq!(result.get("elements"), Some(&expected));
    }
}
