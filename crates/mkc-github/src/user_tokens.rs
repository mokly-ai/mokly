//! The App's scoped-token and revoke calls on a member's user token.
//!
//! Both calls send the App's client ID and client secret as Basic
//! credentials and no bearer token, to `/applications/{client_id}/...` with
//! the client ID escaped as a path segment. Neither call puts a token or the
//! secret in an error.

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error;
use mkc_github_interface::http::{BasicAuth, Credential, Endpoint, Method, Request, Response};
use mkc_github_interface::user_tokens::{
    Error, ErrorResultExt, Result, Revocation, ScopedToken, TokenScope, UserTokens,
};
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Serialize;

use crate::client::GitHub;
use crate::response;

/// The characters that a path segment escapes: all but the unreserved
/// characters of RFC 3986, so a client ID goes out as GitHub documents it.
const SEGMENT: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'.')
    .remove(b'_')
    .remove(b'~');

/// The three fixed permissions of each scoped token.
const PERMISSIONS: Permissions = Permissions {
    contents: "write",
    pull_requests: "write",
    metadata: "read",
};

#[derive(Serialize)]
struct Permissions {
    contents: &'static str,
    pull_requests: &'static str,
    metadata: &'static str,
}

#[derive(Serialize)]
struct ScopeRequest<'a> {
    access_token: &'a str,
    target_id: i64,
    repository_ids: [i64; 1],
    permissions: &'a Permissions,
}

#[derive(Serialize)]
struct TokenRequest<'a> {
    access_token: &'a str,
}

impl UserTokens for GitHub {
    fn scoped(&self, user_token: &Secret, scope: TokenScope) -> Result<ScopedToken> {
        let body = serde_json::to_string(&ScopeRequest {
            access_token: user_token.expose(),
            target_id: scope.target_id,
            repository_ids: [scope.repository_id],
            permissions: &PERMISSIONS,
        })
        .context("encode GitHub scoped-token request")?;
        let response = match self.app_send(Method::Post, "token/scoped", body) {
            Ok(response) => response,
            Err(error::Error::NotFound) => return Err(Error::UserTokenRefused),
            Err(failure) => return Err(outcome(failure)),
        };
        let scoped: ScopedToken =
            serde_json::from_slice(&response.body).context("decode GitHub scoped token")?;
        if scoped.token.expose().is_empty() {
            return Err(Error::Unavailable);
        }
        Ok(scoped)
    }

    fn revoke(&self, token: &Secret) -> Result<Revocation> {
        let body = serde_json::to_string(&TokenRequest {
            access_token: token.expose(),
        })
        .context("encode GitHub token revoke")?;
        match self.app_send(Method::Delete, "token", body) {
            Ok(_) => Ok(Revocation::Revoked),
            Err(error::Error::NotFound) => Ok(Revocation::Gone),
            Err(failure) => Err(outcome(failure)),
        }
    }
}

impl GitHub {
    /// Send `body` to `/applications/{client_id}/{path}` with the App's Basic
    /// credentials, and check the status of the answer.
    fn app_send(&self, method: Method, path: &str, body: String) -> error::Result<Response> {
        let client_id = utf8_percent_encode(&self.oauth.client_id, SEGMENT);
        let request = Request {
            method,
            endpoint: Endpoint::Api(format!("/applications/{client_id}/{path}")),
            credential: Some(Credential::Basic(BasicAuth {
                username: self.oauth.client_id.clone(),
                password: self.oauth.client_secret.clone(),
            })),
            body: Some(body),
        };
        self.http.send(&request).and_then(response::checked)
    }
}

/// The typed outcome of a failed call; the callers handle 404 first.
fn outcome(failure: error::Error) -> Error {
    match failure {
        error::Error::Unauthorized => Error::ClientRefused,
        error::Error::Forbidden => Error::RequestRefused { status: 403 },
        error::Error::Http { status: 422 } => Error::RequestRefused { status: 422 },
        error::Error::RateLimited { retry_after } => Error::RateLimited { retry_after },
        error::Error::Unavailable => Error::Unavailable,
        error::Error::Internal(source) => Error::Internal(source),
        other => Error::internal(other),
    }
}
