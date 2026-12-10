//! Header checks that every Serve route answer shares.

/// Check the headers of an answer that Serve does not let a browser cache.
pub fn headers(response: &reqwest::Response) {
    headers_with_cache(response, "no-store");
}

/// Check the cache, content type and cross-origin headers of an answer.
pub fn headers_with_cache(response: &reqwest::Response, expected: &str) {
    assert_eq!(response.headers()["cache-control"], expected);
    assert_eq!(response.headers()["x-content-type-options"], "nosniff");
    assert!(
        response
            .headers()
            .get("access-control-allow-origin")
            .is_none()
    );
}
