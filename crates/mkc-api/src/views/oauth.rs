//! Browser, public client and account views of the OAuth server.

use std::fmt;

use chrono::{DateTime, Utc};
use mkc_auth::oauth::{Authorization, Tokens};
use mkc_auth::scopes::Scope;
use mkc_store_interface::oauth::OAuthLogin;
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::api_keys::scope_list;

/// Approval command carrying the original authorization request.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AuthorizationInput {
    client_id: String,
    response_type: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    redirect_uri: Option<String>,
    scope: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    state: Option<String>,
    code_challenge: String,
    code_challenge_method: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    device_label: Option<String>,
}

fn optional_string<'de, D: Deserializer<'de>>(input: D) -> Result<Option<String>, D::Error> {
    String::deserialize(input).map(Some)
}

impl AuthorizationInput {
    pub(crate) fn request(&self) -> Authorization<'_> {
        Authorization {
            client_id: &self.client_id,
            response_type: &self.response_type,
            redirect_uri: self.redirect_uri.as_deref(),
            scope: &self.scope,
            state: self.state.as_deref(),
            code_challenge: &self.code_challenge,
            code_challenge_method: &self.code_challenge_method,
            device_label: self.device_label.as_deref(),
        }
    }
}

/// The one-use code returned once after approval.
#[derive(Serialize, ToSchema)]
pub(crate) struct AuthorizationCodeView {
    #[schema(pattern = "^[0-9a-f]{64}$")]
    pub(crate) code: String,
}

impl fmt::Debug for AuthorizationCodeView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("AuthorizationCodeView(<redacted>)")
    }
}

/// OAuth authorization server metadata defined by RFC 8414.
#[derive(Clone, Debug, Serialize, ToSchema)]
pub(crate) struct OAuthDiscovery {
    issuer: String,
    authorization_endpoint: String,
    token_endpoint: String,
    revocation_endpoint: String,
    response_types_supported: [&'static str; 1],
    grant_types_supported: [&'static str; 2],
    code_challenge_methods_supported: [&'static str; 1],
    token_endpoint_auth_methods_supported: [&'static str; 1],
    scopes_supported: Vec<&'static str>,
}

impl OAuthDiscovery {
    pub(crate) fn new(api: &str, app: &str) -> Self {
        Self {
            issuer: api.to_owned(),
            authorization_endpoint: format!("{app}/oauth/authorize"),
            token_endpoint: format!("{api}/v1/oauth/token"),
            revocation_endpoint: format!("{api}/v1/oauth/revoke"),
            response_types_supported: ["code"],
            grant_types_supported: ["authorization_code", "refresh_token"],
            code_challenge_methods_supported: ["S256"],
            token_endpoint_auth_methods_supported: ["none"],
            scopes_supported: Scope::ALL.iter().map(|scope| scope.as_str()).collect(),
        }
    }
}

/// Form fields for the authorization code grant.
#[derive(ToSchema)]
#[expect(
    dead_code,
    reason = "The OpenAPI schema represents the decoded form grant."
)]
pub(crate) struct CodeGrantInput {
    grant_type: CodeGrantType,
    client_id: String,
    code: String,
    redirect_uri: String,
    code_verifier: String,
}

#[derive(ToSchema)]
#[serde(rename_all = "snake_case")]
#[expect(
    dead_code,
    reason = "The OpenAPI schema specifies the literal grant type."
)]
enum CodeGrantType {
    AuthorizationCode,
}

/// Form fields for the refresh token grant.
#[derive(ToSchema)]
#[expect(
    dead_code,
    reason = "The OpenAPI schema represents the decoded form grant."
)]
pub(crate) struct RefreshGrantInput {
    grant_type: RefreshGrantType,
    client_id: String,
    refresh_token: String,
}

#[derive(ToSchema)]
#[serde(rename_all = "snake_case")]
#[expect(
    dead_code,
    reason = "The OpenAPI schema specifies the literal grant type."
)]
enum RefreshGrantType {
    RefreshToken,
}

/// A supported form grant on the token endpoint.
#[derive(ToSchema)]
#[serde(untagged)]
#[expect(
    dead_code,
    reason = "The OpenAPI schema describes the accepted union of form fields."
)]
pub(crate) enum TokenInput {
    Code(CodeGrantInput),
    Refresh(RefreshGrantInput),
}

/// Public client form fields for RFC 7009 revocation.
#[derive(ToSchema)]
#[expect(
    dead_code,
    reason = "The OpenAPI schema represents the decoded form fields."
)]
pub(crate) struct RevokeTokenInput {
    client_id: String,
    token: String,
    #[schema(nullable = false)]
    token_type_hint: Option<String>,
}

#[derive(Serialize, ToSchema)]
enum TokenType {
    Bearer,
}

/// The RFC 6749 token answer and the two Mokly account fields.
#[derive(Serialize, ToSchema)]
pub(crate) struct OAuthTokenView {
    #[schema(pattern = "^mka_[0-9a-f]{64}$")]
    access_token: String,
    token_type: TokenType,
    expires_in: i64,
    #[schema(pattern = "^mkr_[0-9a-f]{64}$")]
    refresh_token: String,
    scope: String,
    account: String,
    login_expires_at: DateTime<Utc>,
}

impl fmt::Debug for OAuthTokenView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("OAuthTokenView(<redacted>)")
    }
}

impl From<Tokens> for OAuthTokenView {
    fn from(tokens: Tokens) -> Self {
        Self {
            access_token: tokens.access_token,
            token_type: TokenType::Bearer,
            expires_in: tokens.expires_in,
            refresh_token: tokens.refresh_token,
            scope: tokens
                .scopes
                .iter()
                .map(Scope::as_str)
                .collect::<Vec<_>>()
                .join(" "),
            account: tokens.account,
            login_expires_at: tokens.login_expires_at,
        }
    }
}

/// OAuth form endpoint errors, independent of the RPC reason catalogue.
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum OAuthErrorCode {
    InvalidRequest,
    InvalidClient,
    InvalidGrant,
    UnsupportedGrantType,
    TemporarilyUnavailable,
}

/// RFC 6749 response. Admission refusals also carry the Retry-After header.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct OAuthErrorView {
    pub(crate) error: OAuthErrorCode,
    #[serde(skip)]
    pub(crate) retry_after: Option<i64>,
}

/// One row in the user's Signed-in apps list.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OAuthLoginView {
    pub(crate) id: Uuid,
    client_id: String,
    #[schema(schema_with = scope_list)]
    scopes: Vec<Scope>,
    #[schema(required)]
    device_label: Option<String>,
    #[schema(required)]
    last_used_at: Option<DateTime<Utc>>,
    current: bool,
}

impl OAuthLoginView {
    pub(crate) fn new(login: OAuthLogin, current: Option<Uuid>) -> Self {
        Self {
            id: login.id,
            client_id: login.client_id,
            scopes: login.scopes.iter().collect(),
            device_label: login.device_label,
            last_used_at: login.last_used_at,
            current: current == Some(login.id),
        }
    }
}
