//! The prepared reqwest request of an App call with Basic credentials.

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_github_interface::http::{BasicAuth, Endpoint, Method, Request};

use crate::transport::reqwest_http;

fn app_request() -> Request {
    Request {
        method: Method::Delete,
        endpoint: Endpoint::Api("/applications/Iv1.fixture/token".into()),
        bearer: None,
        basic: Some(BasicAuth {
            username: "Iv1.fixture".into(),
            password: Secret::new("client-secret".into()),
        }),
        body: Some(r#"{"access_token":"ghu_scoped"}"#.into()),
    }
}

#[test]
fn a_basic_delete_sends_the_app_credentials_and_the_json_body() {
    let http = reqwest_http("https://api.github.com", "https://github.com").unwrap();

    let prepared = http.prepare(&app_request()).unwrap();

    assert_eq!(prepared.method(), reqwest::Method::DELETE);
    assert_eq!(
        prepared.url().as_str(),
        "https://api.github.com/applications/Iv1.fixture/token"
    );
    let authorization: Vec<_> = prepared.headers().get_all("authorization").iter().collect();
    assert_eq!(
        authorization,
        ["Basic SXYxLmZpeHR1cmU6Y2xpZW50LXNlY3JldA=="]
    );
    assert_eq!(prepared.headers()["content-type"], "application/json");
    assert_eq!(
        prepared.body().unwrap().as_bytes().unwrap(),
        br#"{"access_token":"ghu_scoped"}"#
    );
}

#[test]
fn a_request_with_a_bearer_and_basic_credentials_is_refused() {
    let http = reqwest_http("https://api.github.com", "https://github.com").unwrap();
    let mut request = app_request();
    request.bearer = Some(Secret::new("ghu_member".into()));

    assert!(matches!(http.prepare(&request), Err(Error::InvalidRequest)));
}
