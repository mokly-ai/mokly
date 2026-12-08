//! Credential storage and access tests through the routed API and Postgres.

#![allow(clippy::unwrap_used)]

use axum::body::Body;
use axum::http::{Method, Request, header};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use mkc_config::secret_keys::read_secret_keys;
use mkc_config::settings::EnvironmentMock;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use crate::agent_sessions::tests::seed::WORKSPACE;
use crate::agent_sessions::tests::support::{Fixture, Reader, request};

mod access_tests;
mod persistence_tests;
mod validation_tests;

pub(crate) const ACCOUNT: &str = "/v1/account/agent-logins";
const KEY: &str = "private-test-credential";
const TOKEN: &str = "private-test-subscription";
const ENDPOINT: &str = "https://private.example.test/anthropic";
const KEY_ID: &str = "local-test";

pub(crate) fn fixture(configured: bool, http_loopback: bool) -> Option<Fixture> {
    let configuration =
        configured.then(|| format!("{KEY_ID}:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"));
    fixture_from_configuration(configuration, http_loopback)
}

pub(crate) fn fixture_with_materials(
    materials: &[(String, [u8; 32])],
    http_loopback: bool,
) -> Option<Fixture> {
    let configuration = materials
        .iter()
        .map(|(id, material)| format!("{id}:{}", URL_SAFE_NO_PAD.encode(material)))
        .collect::<Vec<_>>()
        .join(",");
    fixture_from_configuration(Some(configuration), http_loopback)
}

fn fixture_from_configuration(
    configuration: Option<String>,
    http_loopback: bool,
) -> Option<Fixture> {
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

pub(crate) fn item(list: &str) -> String {
    format!("{list}/claude")
}

pub(crate) fn put(reader: Reader, path: &str, body: &Value) -> Request<Body> {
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
