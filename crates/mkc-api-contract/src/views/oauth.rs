//! Browser, public client and account views of the OAuth server.

use std::collections::BTreeMap;
use std::fmt;

use chrono::{DateTime, Utc};
use mkc_domain::scopes::Scope;
use serde::de::IgnoredAny;
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::api_keys::scope_list;
use super::oauth_clients::{OAUTH_GRANT_TYPES, OAUTH_RESPONSE_TYPES, PUBLIC_CLIENT_AUTH};

/// Approval command carrying the original authorization request.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
pub struct AuthorizationInput {
    pub client_id: String,
    /// App name shown at approval. Outside apps must supply it. Built-in clients must omit it.
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub client_name: Option<String>,
    pub response_type: String,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub redirect_uri: Option<String>,
    /// Requested scopes. Built-in Mokly clients must supply this field. Outside apps may omit it.
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub scope: Option<String>,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub resource: Option<String>,
    #[serde(default, deserialize_with = "optional_string")]
    #[schema(nullable = false)]
    pub state: Option<String>,
    pub code_challenge: String,
    pub code_challenge_method: String,
    #[serde(default)]
    #[schema(value_type = Option<String>, nullable = false)]
    device_label: DeviceLabel,
    #[serde(flatten)]
    #[schema(ignore)]
    extra: BTreeMap<String, IgnoredAny>,
}

#[derive(Default, Deserialize)]
#[serde(untagged)]
enum DeviceLabel {
    #[serde(skip)]
    #[default]
    Absent,
    Text(String),
    Ignored(IgnoredAny),
}

impl AuthorizationInput {
    /// Label the client supplied, when it is text.
    pub fn device_label(&self) -> Option<&str> {
        match &self.device_label {
            DeviceLabel::Text(label) => Some(label),
            DeviceLabel::Absent | DeviceLabel::Ignored(_) => None,
        }
    }

    /// Known clients use the closed request shape and require a text device label if sent.
    pub fn has_known_client_fields(&self) -> bool {
        self.extra.is_empty()
            && self.client_name.is_none()
            && !matches!(self.device_label, DeviceLabel::Ignored(_))
    }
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
    pub iss: String,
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
    registration_endpoint: String,
    client_id_metadata_document_supported: bool,
    authorization_response_iss_parameter_supported: bool,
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
            registration_endpoint: format!("{api}/v1/oauth/register"),
            client_id_metadata_document_supported: true,
            authorization_response_iss_parameter_supported: true,
            response_types_supported: OAUTH_RESPONSE_TYPES,
            grant_types_supported: OAUTH_GRANT_TYPES,
            code_challenge_methods_supported: ["S256"],
            token_endpoint_auth_methods_supported: [PUBLIC_CLIENT_AUTH],
            scopes_supported: Scope::ALL.iter().map(|scope| scope.as_str()).collect(),
        }
    }

    pub fn issuer(&self) -> &str {
        &self.issuer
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
    #[schema(nullable = false)]
    resource: Option<String>,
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
    #[schema(nullable = false)]
    resource: Option<String>,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub account: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub login_expires_at: Option<DateTime<Utc>>,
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
    InvalidTarget,
    InvalidClientMetadata,
    InvalidRedirectUri,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub host: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub verified: Option<bool>,
}
