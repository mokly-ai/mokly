//! OAuth discovery, public client grants and account login routes.

#![expect(
    dead_code,
    reason = "The document registers the operations executed by the dispatcher."
)]

use std::borrow::Cow;

use mkc_domain::oauth_clients::OAUTH_CLIENTS_JSON;
use serde::Deserialize;
use serde_json::json;
use utoipa::openapi::extensions::Extensions;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{OpenApi, PartialSchema, ToSchema};

use crate::payload::Page;
use crate::views::oauth::{
    AuthorizationCodeView, AuthorizationInput, OAuthDiscovery, OAuthErrorView, OAuthLoginView,
    OAuthTokenView, RevokeTokenInput, TokenInput,
};
use crate::views::oauth_clients::{
    McpResourceMetadata, OAuthClientQuery, OAuthClientView, OAuthRegistrationInput,
    OAuthRegistrationView,
};

use super::error::Error;
use super::parameter_schemas::PositiveInteger;
use super::parameters::{Csrf, Cursor, Limit, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    discover,
    resource,
    register,
    get_client,
    authorize,
    token,
    revoke_token,
    list_logins,
    revoke_login
))]
pub(super) struct Doc;

/// Adds the approval requirements for built-in clients and outside apps.
struct AuthorizationInputSchema;

#[derive(Deserialize)]
struct BuiltInClient {
    id: String,
}

impl PartialSchema for AuthorizationInputSchema {
    fn schema() -> RefOr<Schema> {
        let mut schema = AuthorizationInput::schema();
        let clients: Vec<BuiltInClient> =
            serde_json::from_str(OAUTH_CLIENTS_JSON).unwrap_or_default();
        if !clients.is_empty()
            && let RefOr::T(Schema::Object(object)) = &mut schema
        {
            let client_ids: Vec<_> = clients.into_iter().map(|client| client.id).collect();
            object.extensions = Some(Extensions::from_iter([(
                "allOf",
                json!([{
                    "if": {
                        "required": ["client_id"],
                        "properties": {"client_id": {"enum": client_ids}},
                    },
                    "then": {
                        "required": ["scope"],
                        "not": {"required": ["client_name"]},
                    },
                    "else": {"required": ["client_name"]},
                }]),
            )]));
        }
        schema
    }
}

impl ToSchema for AuthorizationInputSchema {
    fn name() -> Cow<'static, str> {
        AuthorizationInput::name()
    }

    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        AuthorizationInput::schemas(schemas);
    }
}

#[utoipa::path(
    get,
    path = "/.well-known/oauth-authorization-server",
    operation_id = "getOAuthDiscovery",
    tag = "Account",
    summary = "Read the public OAuth authorization server metadata.",
    responses(
        (status = 200, description = "Authorization server metadata.", body = OAuthDiscovery),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn discover() {}

#[utoipa::path(
    get,
    path = "/.well-known/oauth-protected-resource/mcp",
    operation_id = "getMcpResourceMetadata",
    tag = "Account",
    summary = "Read the OAuth protected resource metadata for the MCP endpoint.",
    responses(
        (status = 200, description = "Protected resource metadata.", body = McpResourceMetadata),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn resource() {}

#[utoipa::path(
    post,
    path = "/v1/oauth/register",
    operation_id = "registerOAuthClient",
    tag = "Account",
    summary = "Register an outside app as a public OAuth client.",
    request_body(content = OAuthRegistrationInput, content_type = "application/json"),
    responses(
        (status = 201, description = "Public client registered.", body = OAuthRegistrationView),
        (status = 400, description = "The redirect or client metadata was refused.", body = OAuthErrorView),
        (status = 429, description = "Persistent peer admission limit reached.", body = OAuthErrorView,
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds before another attempt is admitted."))),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([reasons::INTERNAL_ERROR])))
)]
fn register() {}

#[utoipa::path(
    get,
    path = "/v1/oauth/client",
    operation_id = "getOAuthClient",
    tag = "Account",
    summary = "Read the identity and redirect host of an outside app before approval.",
    params(OAuthClientQuery),
    responses(
        (status = 200, description = "Outside app and redirect verified against its metadata.", body = OAuthClientView),
        (status = 429, description = "Persistent peer admission limit reached.", body = Error,
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds before another attempt is admitted."))),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_client() {}

#[utoipa::path(
    post,
    path = "/v1/oauth/authorizations",
    operation_id = "issueOAuthAuthorization",
    tag = "Account",
    summary = "Approve a login and issue its one-use authorization code.",
    params(Csrf, Origin),
    request_body(content = AuthorizationInputSchema, content_type = "application/json"),
    responses(
        (status = 201, description = "Authorization code issued.", body = AuthorizationCodeView),
        (status = 429, description = "Persistent peer admission limit reached.", body = Error,
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds before another attempt is admitted."))),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn authorize() {}

#[utoipa::path(
    post,
    path = "/v1/oauth/token",
    operation_id = "exchangeOAuthToken",
    tag = "Account",
    summary = "Exchange an authorization code or rotate a refresh token.",
    request_body(content = TokenInput, content_type = "application/x-www-form-urlencoded"),
    responses(
        (status = 200, description = "Access and refresh tokens issued.", body = OAuthTokenView),
        (status = 400, description = "The OAuth grant or request was refused.", body = OAuthErrorView),
        (status = 429, description = "Persistent peer admission limit reached.", body = OAuthErrorView,
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds before another attempt is admitted."))),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([reasons::INTERNAL_ERROR])))
)]
fn token() {}

#[utoipa::path(
    post,
    path = "/v1/oauth/revoke",
    operation_id = "revokeOAuthToken",
    tag = "Account",
    summary = "Revoke the login of the supplied OAuth token.",
    request_body(content = RevokeTokenInput, content_type = "application/x-www-form-urlencoded"),
    responses(
        (status = 200, description = "The token was revoked, was unknown, or was an expired access token."),
        (status = 400, description = "The OAuth request was refused.", body = OAuthErrorView),
        (status = 429, description = "Persistent peer admission limit reached.", body = OAuthErrorView,
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds before another attempt is admitted."))),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([reasons::INTERNAL_ERROR])))
)]
fn revoke_token() {}

#[utoipa::path(
    get,
    path = "/v1/account/logins",
    operation_id = "listOAuthLogins",
    tag = "Account",
    summary = "List the caller's active Signed-in apps in order of most recent use.",
    params(Cursor, Limit),
    responses(
        (status = 200, description = "Successful operation.", body = Page<OAuthLoginView>),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_logins() {}

#[utoipa::path(
    delete,
    path = "/v1/account/logins/{loginId}",
    operation_id = "revokeOAuthLogin",
    tag = "Account",
    summary = "Revoke one of the caller's Signed-in apps.",
    params(("loginId" = String, Path, format = "uuid"), Csrf, Origin),
    responses(
        (status = 204, description = "Successful operation."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn revoke_login() {}
