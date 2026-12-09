//! Render authorization of the host origin over real HTTP.

use super::support::host_fixture::{ORIGIN, hosted, render};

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
