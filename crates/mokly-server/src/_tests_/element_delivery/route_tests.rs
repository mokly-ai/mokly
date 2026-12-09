//! Public map requests use the current render routes and JSON response rules.

use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::http::{HeaderMap, Method, StatusCode};
use flate2::read::GzDecoder;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::public_detail::EntryDetail;
use mokly_model::routes;
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::delivery_support::{body, request, router};
use crate::diagnostics::DiagnosticsMock;
use crate::error::ServerError;
use crate::publication::{FixedPublication, Publications, SharedPublication};
use crate::publication_support::ready;
use crate::snapshot::Snapshot;

use super::support::{
    COMPONENT, COMPONENT_MAP, MAP, SCREEN, application, artifact, projected_origin,
};

fn screen_route() -> String {
    routes::view(SCREEN, Viewport::Mobile, ColorScheme::Light)
}

fn map_url(key: &str) -> String {
    format!("/{}", routes::element_map(key))
}

/// The detail of one entry, which holds its document keys.
fn detail(origin: &Snapshot, path: &str) -> EntryDetail {
    origin.detail(path).unwrap()
}

/// The document key of an entry's first view, from its detail.
fn view_key(origin: &Snapshot, path: &str) -> String {
    detail(origin, path).views[0].document_key.clone()
}

fn json_headers(headers: &HeaderMap) {
    assert_eq!(headers["content-type"], "application/json; charset=utf-8");
    assert_eq!(headers["vary"], "Accept-Encoding");
    assert_eq!(headers["x-content-type-options"], "nosniff");
    assert_eq!(headers["cache-control"], "no-store");
    assert_eq!(headers.get("access-control-allow-origin"), None);
}

#[tokio::test]
async fn each_published_view_key_selects_its_own_map() {
    let component = routes::view(COMPONENT, Viewport::Mobile, ColorScheme::Light);
    let origin = projected_origin(
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                let map = if route == component {
                    COMPONENT_MAP
                } else {
                    MAP
                };
                Ok(artifact(Some(map)))
            })),
    );
    let screen_key = &view_key(&origin, SCREEN);
    let component_key = &view_key(&origin, COMPONENT);
    assert_ne!(screen_key, component_key);
    let app = router(application(
        Arc::new(FixedPublication::new(origin.clone())),
        Unimock::new(()),
    ));
    for (key, expected) in [(screen_key, MAP), (component_key, COMPONENT_MAP)] {
        let response = request(&app, Method::GET, &map_url(key), &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "{key}");
        assert_eq!(body(response).await, expected, "{key}");
    }
}

#[tokio::test]
async fn two_gzip_map_requests_share_one_encoding_in_a_fixed_publication() {
    let origin = projected_origin(
        RenderGenerationMock::render
            .each_call(matching!((route) if *route == screen_route()))
            .answers(&|_, _| Ok(artifact(Some(MAP)))),
    );
    let url = map_url(&view_key(&origin, SCREEN));
    let app = router(application(
        Arc::new(FixedPublication::new(origin)),
        Unimock::new(()),
    ));
    let read = async || {
        let response = request(&app, Method::GET, &url, &[("accept-encoding", "gzip")]).await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()["content-encoding"], "gzip");
        body(response).await
    };
    let first = read().await;
    let second = read().await;
    assert!(std::ptr::eq(first.as_ptr(), second.as_ptr()));
    let mut identity = Vec::new();
    GzDecoder::new(first.as_ref())
        .read_to_end(&mut identity)
        .unwrap();
    assert_eq!(identity, MAP);
}

#[tokio::test]
async fn map_get_and_head_share_json_headers_and_publish_rendered_usage() {
    let view = screen_route();
    let origin = projected_origin(
        RenderGenerationMock::render
            .each_call(matching!((route) if *route == screen_route()))
            .answers(&|_, _| Ok(artifact(Some(MAP)))),
    );
    let url = map_url(&origin.document_keys[&view]);
    let publications = Arc::new(SharedPublication::new(origin));
    let mut subscription = publications.subscribe();
    let app = router(application(publications.clone(), Unimock::new(())));
    for (accept, expected_encoding) in [("identity", None), ("gzip", Some("gzip"))] {
        let accept = [("accept-encoding", accept)];
        let response = request(&app, Method::GET, &url, &accept).await;
        assert_eq!(response.status(), StatusCode::OK);
        let headers = response.headers().clone();
        json_headers(&headers);
        assert_eq!(
            headers
                .get("content-encoding")
                .map(|value| value.to_str().unwrap()),
            expected_encoding
        );
        let bytes = body(response).await;
        assert_eq!(headers["content-length"], bytes.len().to_string());
        let identity = if expected_encoding.is_some() {
            let mut identity = Vec::new();
            GzDecoder::new(bytes.as_ref())
                .read_to_end(&mut identity)
                .unwrap();
            identity
        } else {
            bytes.to_vec()
        };
        assert_eq!(identity, MAP);
        let head = request(&app, Method::HEAD, &url, &accept).await;
        assert_eq!(head.status(), StatusCode::OK);
        assert_eq!(head.headers(), &headers);
        assert_eq!(body(head).await.len(), 0);
    }
    assert_eq!(subscription.updates.recv().await.unwrap().revision, 2);
    assert_eq!(
        publications.current().detail(SCREEN).unwrap().views[0].usage,
        ready()
    );
}

#[tokio::test]
async fn unknown_nonvisual_and_mapless_keys_return_identity_404() {
    let renders = Arc::new(Mutex::new(Vec::new()));
    let counted = renders.clone();
    let view = screen_route();
    let origin = projected_origin(
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                counted.lock().unwrap().push(route.to_owned());
                Ok(artifact(None))
            })),
    );
    let keys = [
        "f".repeat(64),
        detail(&origin, &origin.index.pages[0].entry.path)
            .document_key
            .unwrap(),
        detail(&origin, &origin.index.documents[0].entry.path)
            .document_keys
            .unwrap()[0]
            .document_key
            .clone(),
        origin.document_keys[&view].clone(),
    ];
    let app = router(application(
        Arc::new(FixedPublication::new(origin)),
        Unimock::new(()),
    ));
    for key in keys {
        let response = request(
            &app,
            Method::GET,
            &map_url(&key),
            &[("accept-encoding", "gzip")],
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{key}");
        json_headers(response.headers());
        assert_eq!(response.headers().get("content-encoding"), None);
        let result: Value = serde_json::from_slice(&body(response).await).unwrap();
        assert_eq!(result["code"], "not-found");
    }
    assert_eq!(*renders.lock().unwrap(), [view]);
}

#[tokio::test]
async fn a_failed_map_render_returns_an_identity_render_failure() {
    let view = screen_route();
    let origin = projected_origin(
        RenderGenerationMock::render
            .some_call(matching!((route) if *route == screen_route()))
            .returns(Err(GraphError::InputsChanged {
                path: PathBuf::from("private.html"),
            })),
    );
    let url = map_url(&origin.document_keys[&view]);
    let diagnostics = Unimock::new(DiagnosticsMock::failed.some_call(matching!(_)).answers(
        &|_, error| {
            assert!(matches!(error, ServerError::Render { .. }));
        },
    ));
    let app = router(application(
        Arc::new(FixedPublication::new(origin)),
        diagnostics,
    ));
    let response = request(&app, Method::GET, &url, &[("accept-encoding", "gzip")]).await;
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    json_headers(response.headers());
    assert_eq!(response.headers().get("content-encoding"), None);
    let result: Value = serde_json::from_slice(&body(response).await).unwrap();
    assert_eq!(
        result,
        json!({"code":"render-failed","message":"The document could not be rendered. Try again."})
    );
}
