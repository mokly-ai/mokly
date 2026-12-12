//! Session hosts admit the app, exchange grants and reject inaccessible screens.

use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, StatusCode, header};
use mkc_session_host::access::ScreenAccessMock;
use mkc_session_host::access_error::AccessError;
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::test_support::{ID, locations};

use super::session_fixture::{APP, BRANCH, COOKIE, FOREIGN, RENDER, build_router, request};

#[tokio::test]
async fn session_refuses_unlisted_requests_before_health_and_cors() {
    let router = build_router(Unimock::new(()), Unimock::new(()));
    for (method, path, worker_script, preflight) in [
        (Method::OPTIONS, RENDER, false, false),
        (Method::POST, "/_health", false, false),
        (Method::GET, "/_access", false, false),
        (Method::HEAD, "/_access", false, false),
        (Method::PUT, RENDER, false, false),
        (Method::GET, "/_health", true, false),
        (Method::OPTIONS, RENDER, true, true),
    ] {
        for origin in [APP, FOREIGN] {
            let mut input = request(method.clone(), path)
                .header(header::ORIGIN, origin)
                .header("x-request-id", "reader-id");
            if worker_script {
                input = input.header("service-worker", "script");
            }
            if preflight {
                input = input.header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST");
            }
            let response = router
                .clone()
                .oneshot(input.body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(
                response.status(),
                StatusCode::BAD_REQUEST,
                "{method} {path}"
            );
            let fields = response.headers();
            assert_eq!(fields[header::CACHE_CONTROL], "no-store");
            assert!(fields.contains_key(header::CONTENT_SECURITY_POLICY));
            assert_eq!(fields[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
            assert_eq!(fields[header::REFERRER_POLICY], "no-referrer");
            assert!(fields.contains_key("permissions-policy"));
            assert_eq!(fields[header::VARY], "Origin, Cookie, Accept-Encoding");
            assert_eq!(fields["x-request-id"], "reader-id");
            assert_eq!(
                fields
                    .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
                    .map(|value| value.to_str().unwrap()),
                (origin == APP).then_some(APP),
            );
            assert_eq!(
                fields
                    .get(header::ACCESS_CONTROL_ALLOW_CREDENTIALS)
                    .map(|value| value.to_str().unwrap()),
                (origin == APP).then_some("true"),
            );
            assert_eq!(fields.get(header::SET_COOKIE), None);
            if method != Method::HEAD {
                let bytes = to_bytes(response.into_body(), 1024).await.unwrap();
                let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
                assert_eq!(body["error"]["reason"], "validation-failed");
            }
        }
    }
}

#[tokio::test]
async fn session_preflight_grants_render_cors_without_changing_publication_preflights() {
    let router = build_router(Unimock::new(()), Unimock::new(()));
    let options = |builder: axum::http::request::Builder, origin| {
        builder
            .header(header::ORIGIN, origin)
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
            .header(
                header::ACCESS_CONTROL_REQUEST_HEADERS,
                "content-type,x-mokly-render-token,x-request-id",
            )
            .body(Body::empty())
            .unwrap()
    };
    let session = router
        .clone()
        .oneshot(options(request(Method::OPTIONS, RENDER), APP))
        .await
        .unwrap();
    let publication = router
        .clone()
        .oneshot(options(
            Request::builder()
                .method(Method::OPTIONS)
                .uri(RENDER)
                .header(header::HOST, locations().authority(ID)),
            APP,
        ))
        .await
        .unwrap();
    for (answer, expected_fields) in [
        (session, "content-type,x-mokly-render-token,x-request-id"),
        (publication, "content-type,x-request-id"),
    ] {
        assert_eq!(answer.status(), StatusCode::OK);
        let fields = answer.headers();
        assert_eq!(fields[header::ACCESS_CONTROL_ALLOW_ORIGIN], APP);
        assert_eq!(fields[header::ACCESS_CONTROL_ALLOW_CREDENTIALS], "true");
        assert_eq!(
            fields[header::ACCESS_CONTROL_ALLOW_METHODS],
            "GET,HEAD,POST"
        );
        assert_eq!(
            fields[header::ACCESS_CONTROL_ALLOW_HEADERS],
            expected_fields
        );
        assert_eq!(fields[header::VARY], "Origin, Cookie, Accept-Encoding");
        assert_eq!(fields.get(header::SET_COOKIE), None);
    }

    let denied = router
        .oneshot(options(request(Method::OPTIONS, RENDER), FOREIGN))
        .await
        .unwrap();
    assert_eq!(denied.status(), StatusCode::OK);
    assert_eq!(
        denied.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN),
        None
    );
    assert_eq!(
        denied
            .headers()
            .get(header::ACCESS_CONTROL_ALLOW_CREDENTIALS),
        None
    );
}

#[tokio::test]
async fn session_exchange_sets_the_partitioned_host_cookie_only_for_the_app() {
    let access = Unimock::new(
        ScreenAccessMock::exchange
            .some_call(matching!(&BRANCH, "grant"))
            .returns(Ok("signed".into())),
    );
    let router = build_router(access, Unimock::new(()));
    let exchange = |origin| {
        request(Method::POST, "/_access")
            .header(header::ORIGIN, origin)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(r#"{"grant":"grant"}"#))
            .unwrap()
    };
    let answer = router.clone().oneshot(exchange(APP)).await.unwrap();
    assert_eq!(answer.status(), StatusCode::NO_CONTENT);
    let fields = answer.headers();
    assert_eq!(
        fields[header::SET_COOKIE],
        "__Host-mkc_screens=signed; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=300"
    );
    assert_eq!(fields[header::ACCESS_CONTROL_ALLOW_ORIGIN], APP);
    assert_eq!(fields[header::ACCESS_CONTROL_ALLOW_CREDENTIALS], "true");
    assert_eq!(fields[header::CACHE_CONTROL], "no-store");

    let answer = router.oneshot(exchange(FOREIGN)).await.unwrap();
    assert_eq!(answer.status(), StatusCode::FORBIDDEN);
    assert_eq!(answer.headers().get(header::SET_COOKIE), None);
    assert_eq!(
        answer.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN),
        None
    );
}

#[tokio::test]
async fn session_exchange_refuses_a_json_array_before_consuming_the_grant() {
    let router = build_router(Unimock::new(()), Unimock::new(()));
    let response = router
        .oneshot(
            request(Method::POST, "/_access")
                .header(header::ORIGIN, APP)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(r#"["grant"]"#))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    assert_eq!(response.headers().get(header::SET_COOKIE), None);
    assert_eq!(response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN], APP);
    let bytes = to_bytes(response.into_body(), 1024).await.unwrap();
    let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(body["error"]["reason"], "validation-failed");
}

#[tokio::test]
async fn session_denials_clear_invalid_cookies_and_distinguish_unknown_or_offline_branches() {
    let access = Unimock::new((
        ScreenAccessMock::authorize
            .some_call(matching!(&BRANCH, None))
            .returns(Err(AccessError::Unauthorized)),
        ScreenAccessMock::authorize
            .some_call(matching!(&BRANCH, Some("unknown")))
            .returns(Err(AccessError::NotFound)),
        ScreenAccessMock::authorize
            .some_call(matching!(&BRANCH, Some("signed")))
            .returns(Err(AccessError::Unavailable)),
    ));
    let router = build_router(access, Unimock::new(()));
    for (cookie, status, reason, clear) in [
        (None, StatusCode::UNAUTHORIZED, "unauthenticated", true),
        (
            Some("__Host-mkc_screens=unknown"),
            StatusCode::NOT_FOUND,
            "not-found",
            false,
        ),
        (
            Some(COOKIE),
            StatusCode::SERVICE_UNAVAILABLE,
            "unavailable",
            false,
        ),
    ] {
        let mut input =
            request(Method::GET, "/mokly-viewer/index.json").header(header::ORIGIN, APP);
        if let Some(cookie) = cookie {
            input = input.header(header::COOKIE, cookie);
        }
        let response = router
            .clone()
            .oneshot(input.body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(response.status(), status);
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert_eq!(
            response.headers()[header::ACCESS_CONTROL_ALLOW_CREDENTIALS],
            "true"
        );
        assert_eq!(
            response.headers().get(header::SET_COOKIE).map(|value| value.to_str().unwrap()),
            clear.then_some("__Host-mkc_screens=; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=0")
        );
        let body = to_bytes(response.into_body(), 1024).await.unwrap();
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body["error"]["reason"], reason);
    }
}

#[tokio::test]
async fn session_rejects_posts_outside_render_and_bodies_over_the_render_limit() {
    let router = build_router(Unimock::new(()), Unimock::new(()));
    for (path, body) in [
        ("/api/render", Body::empty()),
        (RENDER, Body::from(vec![0; 65_537])),
    ] {
        let response = router
            .clone()
            .oneshot(
                request(Method::POST, path)
                    .header(header::COOKIE, COOKIE)
                    .body(body)
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{path}");
    }
}
