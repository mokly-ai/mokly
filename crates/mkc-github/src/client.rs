//! Trait-backed provider client shared by repository, check and identity adapters.

use std::sync::Arc;

use mkc_github_interface::credentials::{AppJwt, Secret, Tokens};
use mkc_github_interface::error::{Error, ErrorResultExt, Result};
use mkc_github_interface::http::{Credential, Endpoint, Http, Method, Request, Response};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Serialize;

use crate::response;

/// OAuth configuration; secret values deliberately have no Debug representation.
pub struct OAuthSettings {
    /// Registered GitHub App client ID.
    pub client_id: String,
    /// App client secret.
    pub client_secret: Secret,
    /// Exact registered callback on the app origin.
    pub redirect_uri: String,
}

/// Concrete implementation composed once and consumed through provider traits.
pub struct GitHub {
    /// HTTP transport, including explicit rate-limit retry policy.
    pub http: Arc<dyn Http>,
    /// Installation token manager.
    pub tokens: Arc<dyn Tokens>,
    /// App signing boundary.
    pub jwt: Arc<dyn AppJwt>,
    /// User token exchange settings.
    pub oauth: OAuthSettings,
}

impl GitHub {
    pub(crate) fn installed(
        &self,
        installation: i64,
        method: Method,
        path: String,
        body: Option<String>,
    ) -> Result<Response> {
        if installation <= 0 {
            return Err(Error::InvalidRequest);
        }
        let mut request = Request {
            method,
            endpoint: Endpoint::Api(path),
            credential: Some(Credential::Bearer(self.tokens.get(installation)?)),
            body,
        };
        let first = self.http.send(&request).and_then(response::checked);
        match first {
            Err(Error::Unauthorized) => {
                self.tokens.invalidate(installation)?;
                request.credential = Some(Credential::Bearer(self.tokens.get(installation)?));
                response::checked(self.http.send(&request)?)
            }
            other => other,
        }
    }

    /// Read `path` with a member's user token, and classify GitHub's status.
    pub(crate) fn user_request(&self, token: &Secret, path: String) -> Result<Response> {
        response::checked(self.user_exchange(token, Method::Get, path, None)?)
    }

    /// Send one request with a member's user token, and give GitHub's answer
    /// with its status unclassified, so that the caller can read the body of
    /// a refusal. A 401 is final, because only the token's owner can renew a
    /// user token.
    pub(crate) fn user_exchange(
        &self,
        token: &Secret,
        method: Method,
        path: String,
        body: Option<String>,
    ) -> Result<Response> {
        self.http.send(&Request {
            method,
            endpoint: Endpoint::Api(path),
            credential: Some(Credential::Bearer(token.clone())),
            body,
        })
    }
}

pub(crate) fn repository_path(repository: &str) -> Result<String> {
    Ok(repository_owner_and_path(repository)?.1)
}

/// The owner of `repository`, an `owner/name` full name whose two parts are
/// valid GitHub names, with the API path of the repository.
pub(crate) fn repository_owner_and_path(repository: &str) -> Result<(&str, String)> {
    match repository.split_once('/') {
        Some((owner, name)) if valid_name(owner) && valid_name(name) => {
            Ok((owner, format!("/repos/{repository}")))
        }
        _ => Err(Error::InvalidRequest),
    }
}

pub(crate) fn valid_name(value: &str) -> bool {
    !value.is_empty()
        && value != "."
        && value != ".."
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte))
}

/// `branch` escaped for one path segment or one query value of a GitHub URL.
/// Every byte other than an ASCII letter or digit becomes `%XX`, because a
/// branch name can hold `/`, `+`, `#`, `&` and `%`. An empty name is refused.
pub(crate) fn branch_name(branch: &str) -> Result<String> {
    if branch.is_empty() {
        return Err(Error::InvalidRequest);
    }
    Ok(escaped(branch))
}

/// `branch` escaped as a whole path segment, as [`branch_name`] gives it.
/// URL resolution reads `.` and `..` as dot segments, also when they are
/// escaped, so the request would read another path. No Git branch has these
/// names, so both are absent before any request.
pub(crate) fn branch_segment(branch: &str) -> Result<String> {
    if branch == "." || branch == ".." {
        return Err(Error::NotFound);
    }
    branch_name(branch)
}

/// `value` with every byte other than an ASCII letter or digit escaped, for
/// one path segment or one query value.
pub(crate) fn escaped(value: &str) -> String {
    utf8_percent_encode(value, NON_ALPHANUMERIC).to_string()
}

/// Whether a value is a full Git object ID: 40 or 64 hexadecimal digits.
pub(crate) fn object_id(value: &str) -> bool {
    matches!(value.len(), 40 | 64) && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

pub(crate) fn json<T: Serialize>(value: &T) -> Result<Option<String>> {
    Ok(Some(
        serde_json::to_string(value).context("encode GitHub request")?,
    ))
}
