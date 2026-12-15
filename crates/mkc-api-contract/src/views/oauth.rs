//! Browser, public client and account views of the OAuth server.

use std::fmt;

use chrono::{DateTime, Utc};
use mkc_domain::scopes::Scope;
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::api_keys::scope_list;

/// Approval command carrying the original authorization request.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AuthorizationInput {
    pub client_id: String,
    pub response_type: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub redirect_uri: Option<String>,
    pub scope: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub state: Option<String>,
    pub code_challenge: String,
    pub code_challenge_method: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub device_label: Option<String>,
}

fn optional_string<'de, D: Deserializer<'de>>(input: D) -> Result<Option<String>, D::Error> {
    String::deserialize(input).map(Some)
}

/// The one-use code returned once after approval.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
pub struct AuthorizationCodeView {
    #[schema(pattern = "^[0-9a-f]{64}$")]
    pub code: String,
}

impl fmt::Debug for AuthorizationCodeView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("AuthorizationCodeView(<redacted>)")
    }
}

/// OAuth authorization server metadata defined by RFC 8414.
#[derive(Clone, Debug, Serialize, ToSchema)]
pub struct OAuthDiscovery {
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

#[expect(missing_docs, reason = "each method name says what it returns")]
impl OAuthDiscovery {
    pub fn new(api: &str, app: &str) -> Self {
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

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
pub enum TokenType {
    Bearer,
}

/// The RFC 6749 token answer and the two Mokly account fields.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
pub struct OAuthTokenView {
    #[schema(pattern = "^mka_[0-9a-f]{64}$")]
    pub access_token: String,
    pub token_type: TokenType,
    pub expires_in: i64,
    #[schema(pattern = "^mkr_[0-9a-f]{64}$")]
    pub refresh_token: String,
    pub scope: String,
    pub account: String,
    pub login_expires_at: DateTime<Utc>,
}

impl fmt::Debug for OAuthTokenView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("OAuthTokenView(<redacted>)")
    }
}

/// OAuth form endpoint errors, independent of the RPC reason catalogue.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum OAuthErrorCode {
    InvalidRequest,
    InvalidClient,
    InvalidGrant,
    UnsupportedGrantType,
    TemporarilyUnavailable,
}

/// RFC 6749 response. Admission refusals also carry the Retry-After header.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
pub struct OAuthErrorView {
    pub error: OAuthErrorCode,
    #[serde(skip)]
    pub retry_after: Option<i64>,
}

/// One row in the user's Signed-in apps list.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OAuthLoginView {
    pub id: Uuid,
    pub client_id: String,
    #[schema(schema_with = scope_list)]
    pub scopes: Vec<Scope>,
    #[schema(required)]
    pub device_label: Option<String>,
    #[schema(required)]
    pub last_used_at: Option<DateTime<Utc>>,
    pub current: bool,
}
