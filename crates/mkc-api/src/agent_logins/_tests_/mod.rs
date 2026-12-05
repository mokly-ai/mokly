//! Credential storage and access tests through the routed API and Postgres.

#![allow(clippy::unwrap_used)]

use axum::body::Body;
use axum::http::{Method, Request, header};
use mkc_config::secret_keys::read_secret_keys;
use mkc_config::settings::EnvironmentMock;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use crate::agent_sessions::tests::seed::WORKSPACE;
use crate::agent_sessions::tests::support::{Fixture, Reader, request};

mod access_tests;
mod persistence_tests;
mod validation_tests;

const ACCOUNT: &str = "/v1/account/agent-logins";
const KEY: &str = "private-test-credential";
const TOKEN: &str = "private-test-subscription";
const ENDPOINT: &str = "https://private.example.test/anthropic";
const KEY_ID: &str = "local-test";

fn fixture(configured: bool, http_loopback: bool) -> Option<Fixture> {
    let configuration =
        configured.then(|| format!("{KEY_ID}:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"));
    let environment = Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_SECRET_KEYS"))
            .returns(configuration),
    );
    Fixture::with_agent_logins(read_secret_keys(&environment).unwrap(), http_loopback)
}

fn workspace() -> String {
    format!("/v1/workspaces/{WORKSPACE}/agent-logins")
}

fn item(list: &str) -> String {
    format!("{list}/claude")
}

fn put(reader: Reader, path: &str, body: &Value) -> Request<Body> {
    request(Method::PUT, Some(reader), path, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .unwrap()
}

fn remove(reader: Reader, path: &str) -> Request<Body> {
    request(Method::DELETE, Some(reader), path, true)
        .body(Body::empty())
        .unwrap()
}
