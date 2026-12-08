//! The App's scoped-token and revoke calls: their requests and outcomes.

use std::collections::BTreeMap;
use std::io::{Error as IoError, ErrorKind};
use std::sync::{Arc, Mutex};

use chrono::{DateTime, Utc};
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error;
use mkc_github_interface::http::{Endpoint, HttpMock, Method, Request, Response};
use mkc_github_interface::user_tokens::{Error, Revocation, TokenScope, UserTokens};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::client::GitHub;

use super::fixtures::{api, client, response};

/// The method, the endpoint, whether a bearer token went, the Basic user
/// name and password, and the JSON body of one request.
type Sent = (Method, Endpoint, bool, Option<(String, String)>, Value);

/// A client whose transport records each request and answers `answer`.
fn recording(answer: Response) -> (GitHub, Arc<Mutex<Vec<Sent>>>) {
    let sent = Arc::new(Mutex::new(Vec::new()));
    let record = sent.clone();
    let http = Unimock::new(HttpMock::send.each_call(matching!(_)).answers_arc(Arc::new(
        move |_, request: &Request| {
            record.lock().unwrap().push((
                request.method,
                request.endpoint.clone(),
                request.bearer.is_some(),
                request
                    .basic
                    .as_ref()
                    .map(|basic| (basic.username.clone(), basic.password.expose().to_owned())),
                serde_json::from_str(request.body.as_deref().unwrap()).unwrap(),
            ));
            Ok(answer.clone())
        },
    )));
    (client(http), sent)
}

fn status(status: u16) -> Response {
    Response {
        status,
        headers: BTreeMap::new(),
        body: Vec::new(),
    }
}

fn app_credentials() -> Option<(String, String)> {
    Some(("Iv1.fixture".to_owned(), "client-secret".to_owned()))
}

const SCOPE: TokenScope = TokenScope {
    target_id: 42,
    repository_id: 43,
};

#[test]
fn a_scoped_token_call_sends_the_app_credentials_the_repository_and_three_permissions() {
    let (github, sent) = recording(response("scoped-token"));

    let scoped = github
        .scoped(&Secret::new("ghu_member".into()), SCOPE)
        .unwrap();

    assert_eq!(
        sent.lock().unwrap().as_slice(),
        [(
            Method::Post,
            api("/applications/Iv1.fixture/token/scoped"),
            false,
            app_credentials(),
            json!({
                "access_token": "ghu_member",
                "target_id": 42,
                "repository_ids": [43],
                "permissions": {"contents": "write", "pull_requests": "write", "metadata": "read"},
            }),
        )]
    );
    assert_eq!(scoped.token.expose(), "ghu_sanitized_scoped_fixture");
    assert_eq!(
        scoped.expires_at,
        Some("2026-09-16T20:00:00Z".parse::<DateTime<Utc>>().unwrap())
    );
    let debug = format!("{scoped:?}");
    assert!(!debug.contains("ghu_"), "{debug}");
}

#[test]
fn a_scoped_token_with_a_null_expiry_has_no_expiry() {
    let mut answer = response("scoped-token");
    let mut body: Value = serde_json::from_slice(&answer.body).unwrap();
    body["expires_at"] = Value::Null;
    answer.body = serde_json::to_vec(&body).unwrap();
    let (github, _) = recording(answer);

    let scoped = github
        .scoped(&Secret::new("ghu_member".into()), SCOPE)
        .unwrap();

    assert_eq!(scoped.expires_at, None);
}

#[test]
fn a_revoke_deletes_the_token_with_the_app_credentials_and_reads_404_as_gone() {
    let (github, sent) = recording(status(204));
    let token = Secret::new("ghu_scoped".into());

    assert_eq!(github.revoke(&token).unwrap(), Revocation::Revoked);

    assert_eq!(
        sent.lock().unwrap().as_slice(),
        [(
            Method::Delete,
            api("/applications/Iv1.fixture/token"),
            false,
            app_credentials(),
            json!({"access_token": "ghu_scoped"}),
        )]
    );
    let (github, _) = recording(status(404));
    assert_eq!(github.revoke(&token).unwrap(), Revocation::Gone);
}

#[test]
fn the_client_id_is_escaped_as_one_path_segment() {
    let (mut github, sent) = recording(status(204));
    github.oauth.client_id = "Iv1.a/b c".into();

    github.revoke(&Secret::new("ghu_scoped".into())).unwrap();

    assert_eq!(
        sent.lock().unwrap()[0].1,
        api("/applications/Iv1.a%2Fb%20c/token")
    );
}

/// A comparable form of each outcome of the user-token calls.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Outcome {
    UserTokenRefused,
    RequestRefused(u16),
    ClientRefused,
    RateLimited(u64),
    Unavailable,
    Internal,
}

/// The outcome of a failed call, or `None` for a call that gave a value.
fn outcome<T>(result: &Result<T, Error>) -> Option<Outcome> {
    let error = result.as_ref().err()?;
    Some(match error {
        Error::UserTokenRefused => Outcome::UserTokenRefused,
        Error::RequestRefused { status } => Outcome::RequestRefused(*status),
        Error::ClientRefused => Outcome::ClientRefused,
        Error::RateLimited { retry_after } => Outcome::RateLimited(*retry_after),
        Error::Unavailable => Outcome::Unavailable,
        Error::Internal(_) => Outcome::Internal,
    })
}

#[test]
fn each_refusal_of_the_two_calls_has_its_typed_outcome() {
    let cases = [
        (404, Outcome::UserTokenRefused),
        (403, Outcome::RequestRefused(403)),
        (422, Outcome::RequestRefused(422)),
        (401, Outcome::ClientRefused),
        (429, Outcome::RateLimited(60)),
        (503, Outcome::Unavailable),
        (400, Outcome::Internal),
    ];
    for (code, expected) in cases {
        let (github, _) = recording(status(code));
        let result = github.scoped(&Secret::new("ghu_member".into()), SCOPE);
        assert_eq!(outcome(&result), Some(expected), "scoped call, HTTP {code}");
    }
    for (code, expected) in cases.into_iter().skip(1) {
        let (github, _) = recording(status(code));
        let result = github.revoke(&Secret::new("ghu_scoped".into()));
        assert_eq!(outcome(&result), Some(expected), "revoke, HTTP {code}");
    }
}

#[test]
fn a_transport_failure_and_an_empty_token_are_not_a_token() {
    let github = client(Unimock::new(
        HttpMock::send.each_call(matching!(_)).answers(&|_, _| {
            Err(error::Error::internal(IoError::from(
                ErrorKind::ConnectionReset,
            )))
        }),
    ));
    let result = github.revoke(&Secret::new("ghu_scoped".into()));
    assert_eq!(outcome(&result), Some(Outcome::Internal));

    let mut answer = response("scoped-token");
    let mut body: Value = serde_json::from_slice(&answer.body).unwrap();
    body["token"] = json!("");
    answer.body = serde_json::to_vec(&body).unwrap();
    let (github, _) = recording(answer);
    let result = github.scoped(&Secret::new("ghu_member".into()), SCOPE);
    assert_eq!(outcome(&result), Some(Outcome::Unavailable));
}
