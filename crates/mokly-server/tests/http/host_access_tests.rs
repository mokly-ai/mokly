//! Hosted response headers, preflight, and render authorization.

use mokly_model::namespace::{generated, viewer};
use reqwest::{Method, Response};

use super::support::host_fixture::{DOCUMENT, ORIGIN, comparison, hosted, render, url};

fn cors(response: &Response, path: &str) {
    let headers = response.headers();
    assert_eq!(
        headers
            .get("access-control-allow-origin")
            .map(|value| value.as_bytes()),
        Some(ORIGIN.as_bytes()),
        "{path}"
    );
    for name in [
        "access-control-allow-credentials",
        "access-control-expose-headers",
    ] {
        assert!(!headers.contains_key(name), "{path}: {name}");
    }
    assert!(
        headers
            .get_all("vary")
            .iter()
            .all(|value| value == "Accept-Encoding"),
        "{path}: Vary can only describe compression"
    );
}

#[tokio::test]
async fn hosted_responses_name_the_configured_origin() {
    let harness = hosted(|_| {}).await;
    for (token, expected) in [
        (harness.snapshot.render_token.as_str(), 200),
        ("wrong", 403),
    ] {
        let response = render(&harness)
            .header("origin", &harness.url)
            .header("x-mokly-render-token", token)
            .send()
            .await
            .unwrap();
        assert_eq!(response.status(), expected);
        cors(&response, "render POST");
    }
    for (method, path, origin, host, status, content_type) in [
        (
            Method::GET,
            viewer("index.json"),
            ORIGIN,
            None,
            200,
            Some("application/json; charset=utf-8"),
        ),
        (
            Method::GET,
            viewer("entries/home.json"),
            ORIGIN,
            None,
            200,
            Some("application/json; charset=utf-8"),
        ),
        (
            Method::GET,
            viewer("live.json"),
            ORIGIN,
            None,
            200,
            Some("application/json; charset=utf-8"),
        ),
        (
            Method::GET,
            viewer("events"),
            ORIGIN,
            None,
            200,
            Some("text/event-stream"),
        ),
        (
            Method::HEAD,
            viewer("events"),
            ORIGIN,
            None,
            200,
            Some("text/event-stream"),
        ),
        (
            Method::GET,
            generated(DOCUMENT),
            ORIGIN,
            None,
            200,
            Some("text/html; charset=utf-8"),
        ),
        (
            Method::GET,
            viewer("client/frame-probe.js"),
            ORIGIN,
            None,
            200,
            Some("text/javascript; charset=utf-8"),
        ),
        (Method::GET, comparison(), ORIGIN, None, 204, None),
        (
            Method::GET,
            "missing".into(),
            "https://other.example",
            None,
            404,
            Some("application/json; charset=utf-8"),
        ),
        (
            Method::GET,
            "index.html".into(),
            ORIGIN,
            Some("foreign.example:80"),
            403,
            Some("application/json; charset=utf-8"),
        ),
        (
            Method::GET,
            viewer("components/render"),
            ORIGIN,
            None,
            405,
            Some("application/json; charset=utf-8"),
        ),
    ] {
        let case = format!("{method} {path}");
        let mut request = harness
            .client
            .request(method, url(&harness, &path))
            .header("origin", origin);
        if let Some(host) = host {
            request = request.header("host", host);
        }
        let response = request.send().await.unwrap();
        assert_eq!(response.status(), status, "{case}");
        cors(&response, &case);
        assert_eq!(
            response
                .headers()
                .get("content-type")
                .and_then(|value| value.to_str().ok()),
            content_type,
            "{case} content type"
        );
    }
    let response = harness.client.get(url(&harness, "")).send().await.unwrap();
    cors(&response, "GET / without Origin");
    harness.close().await;
}

#[tokio::test]
async fn only_the_host_origin_can_preflight_the_render_route() {
    let harness = hosted(|_| {}).await;
    let render = viewer("components/render");
    let live = viewer("live.json");
    for (case, path, origins, host, status, allow) in [
        ("host origin", &render, vec![ORIGIN], None, 204, None),
        (
            "foreign origin",
            &render,
            vec!["https://other.example"],
            None,
            405,
            Some("POST"),
        ),
        (
            "null origin",
            &render,
            vec!["null"],
            None,
            405,
            Some("POST"),
        ),
        ("missing origin", &render, vec![], None, 405, Some("POST")),
        (
            "duplicate origin",
            &render,
            vec![ORIGIN, ORIGIN],
            None,
            405,
            Some("POST"),
        ),
        (
            "wrong path",
            &live,
            vec![ORIGIN],
            None,
            405,
            Some("GET, HEAD"),
        ),
        (
            "foreign Host",
            &render,
            vec![ORIGIN],
            Some("foreign.example:80"),
            403,
            None,
        ),
    ] {
        let mut request = harness
            .client
            .request(Method::OPTIONS, url(&harness, path))
            .header("access-control-request-method", "POST")
            .header(
                "access-control-request-headers",
                "content-type,x-mokly-render-token",
            );
        for origin in origins {
            request = request.header("origin", origin);
        }
        if let Some(host) = host {
            request = request.header("host", host);
        }
        let response = request.send().await.unwrap();
        assert_eq!(response.status(), status, "{case}");
        cors(&response, case);
        let headers = response.headers();
        let read = |name| headers.get(name).and_then(|value| value.to_str().ok());
        assert_eq!(read("allow"), allow, "{case}");
        assert_eq!(
            read("access-control-allow-methods"),
            (status == 204).then_some("POST"),
            "{case}"
        );
        assert_eq!(
            read("access-control-allow-headers"),
            (status == 204).then_some("Content-Type, X-Mokly-Render-Token"),
            "{case}"
        );
        assert_eq!(read("cache-control"), Some("no-store"), "{case}");
        assert_eq!(read("x-content-type-options"), Some("nosniff"), "{case}");
        assert_eq!(read("access-control-max-age"), None, "{case}");
    }
    harness.close().await;
}

#[tokio::test]
async fn render_requires_one_trusted_origin_and_the_token() {
    let harness = hosted(|_| {}).await;
    let token = harness.snapshot.render_token.as_str();
    let other = "https://other.example";
    for (case, origin, token, extra, status) in [
        ("host origin", ORIGIN, Some(token), None, 200),
        ("local origin", harness.url.as_str(), Some(token), None, 200),
        ("missing token", ORIGIN, None, None, 403),
        ("wrong token", ORIGIN, Some("wrong"), None, 403),
        ("foreign origin", other, Some(token), None, 403),
        ("null origin", "null", Some(token), None, 403),
        ("uppercase", "HTTPS://HOST.EXAMPLE", Some(token), None, 403),
        (
            "trailing slash",
            "https://host.example/",
            Some(token),
            None,
            403,
        ),
        (
            "default port",
            "https://host.example:443",
            Some(token),
            None,
            403,
        ),
        (
            "forwarded host",
            other,
            Some(token),
            Some(("x-forwarded-host", ORIGIN)),
            403,
        ),
        (
            "forwarded",
            other,
            Some(token),
            Some(("forwarded", "proto=https;host=host.example")),
            403,
        ),
        (
            "duplicate origin",
            ORIGIN,
            Some(token),
            Some(("origin", ORIGIN)),
            403,
        ),
        (
            "duplicate token",
            ORIGIN,
            Some(token),
            Some(("x-mokly-render-token", token)),
            403,
        ),
    ] {
        let mut request = render(&harness).header("origin", origin);
        if let Some(token) = token {
            request = request.header("x-mokly-render-token", token);
        }
        if let Some((name, value)) = extra {
            request = request.header(name, value);
        }
        let response = request.send().await.unwrap();
        assert_eq!(response.status(), status, "{case}");
    }
    harness.close().await;
}
