//! Public map requests use the current render routes and JSON response rules.

use std::collections::BTreeMap;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use axum::http::{HeaderMap, Method, StatusCode};
use flate2::read::GzDecoder;
use mokly_graph::error::GraphError;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::routes;
use serde_json::{Value, json};
use unimock::{Clause, MockFn, Unimock, matching};

use crate::delivery_support::{body, request, router};
use crate::diagnostics::DiagnosticsMock;
use crate::error::ServerError;
use crate::publication::{FixedPublication, Publications, SharedPublication};
use crate::publication_support::{ready, snapshot};
use crate::snapshot::Snapshot;

use super::support::{MAP, application, artifact, documents};

const VIEW: &str = "screen-0/index.mobile.html";

fn origin(render: impl Clause) -> Arc<Snapshot> {
    let mut origin = snapshot(1, Arc::new(Unimock::new(())));
    let snapshot = Arc::make_mut(&mut origin);
    let page = &snapshot.index.pages[0];
    let document = &snapshot.index.documents[0];
    let plans: BTreeMap<_, _> = [
        (
            VIEW.into(),
            &snapshot.index.screens[0].visual.views[0].document_key,
            Some(Viewport::Mobile),
        ),
        (
            routes::document(&page.entry.path, ColorScheme::Light),
            &page.document_key,
            None,
        ),
        (
            routes::document(&document.entry.path, ColorScheme::Light),
            &document.document_keys[0].document_key,
            None,
        ),
    ]
    .into_iter()
    .enumerate()
    .map(|(entry, (route, key, viewport))| {
        snapshot.document_keys.insert(route.clone(), key.clone());
        (
            route.clone(),
            DocumentPlan {
                route,
                key: NodeKey(key.clone()),
                resource_key: key.clone(),
                entry,
                viewport,
                color_scheme: ColorScheme::Light,
                stylesheets: vec![],
            },
        )
    })
    .collect();
    Arc::make_mut(&mut snapshot.generation).documents = documents(plans, render);
    origin
}

fn map_url(key: &str) -> String {
    format!("/{}", routes::element_map(key))
}

fn json_headers(headers: &HeaderMap) {
    assert_eq!(headers["content-type"], "application/json; charset=utf-8");
    assert_eq!(headers["vary"], "Accept-Encoding");
    assert_eq!(headers["x-content-type-options"], "nosniff");
    assert_eq!(headers["cache-control"], "no-store");
    assert_eq!(headers.get("access-control-allow-origin"), None);
}

#[tokio::test]
async fn map_get_and_head_share_json_headers_and_publish_rendered_usage() {
    let origin = origin(
        RenderGenerationMock::render
            .each_call(matching!((route) if *route == VIEW))
            .answers(&|_, _| Ok(artifact(Some(MAP)))),
    );
    let url = map_url(&origin.document_keys[VIEW]);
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
        publications.current().detail("screen-0").unwrap().views[0].usage,
        ready()
    );
}

#[tokio::test]
async fn unknown_nonvisual_and_mapless_keys_return_identity_404() {
    let renders = Arc::new(Mutex::new(Vec::new()));
    let counted = renders.clone();
    let origin = origin(
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                counted.lock().unwrap().push(route.to_owned());
                Ok(artifact(None))
            })),
    );
    let keys = [
        "f".repeat(64),
        origin.index.pages[0].document_key.clone(),
        origin.index.documents[0].document_keys[0]
            .document_key
            .clone(),
        origin.document_keys[VIEW].clone(),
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
    assert_eq!(*renders.lock().unwrap(), [VIEW]);
}

#[tokio::test]
async fn a_failed_map_render_returns_an_identity_render_failure() {
    let origin = origin(
        RenderGenerationMock::render
            .some_call(matching!((route) if *route == VIEW))
            .returns(Err(GraphError::InputsChanged {
                path: PathBuf::from("private.html"),
            })),
    );
    let url = map_url(&origin.document_keys[VIEW]);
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
