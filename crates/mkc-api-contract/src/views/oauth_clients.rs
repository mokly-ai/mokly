//! Public registration and browser lookup of outside OAuth clients.

use mkc_domain::oauth_clients::{MCP_OAUTH_SCOPES, MCP_RESOURCE_PATH};
use mkc_domain::scopes::Scope;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

pub(super) const OAUTH_GRANT_TYPES: [&str; 2] = ["authorization_code", "refresh_token"];
pub(super) const OAUTH_RESPONSE_TYPES: [&str; 1] = ["code"];
pub(super) const PUBLIC_CLIENT_AUTH: &str = "none";

/// Client metadata accepted by dynamic registration. Other metadata is ignored.
#[derive(Deserialize, ToSchema)]
pub struct OAuthRegistrationInput {
    /// Display name, cleaned before storage.
    pub client_name: String,
    /// The app's redirects, in preference order.
    #[schema(min_items = 1, max_items = 10)]
    pub redirect_uris: Vec<String>,
}

/// The public client and metadata that the server registered.
#[derive(Debug, Serialize, ToSchema)]
pub struct OAuthRegistrationView {
    /// Public identifier assigned by the server.
    #[schema(pattern = "^[0-9a-f]{32}$")]
    pub client_id: String,
    /// UTC creation time in seconds since the Unix epoch.
    pub client_id_issued_at: i64,
    /// Cleaned display name.
    pub client_name: String,
    /// Accepted redirects as supplied.
    pub redirect_uris: Vec<String>,
    /// Supported grants.
    grant_types: [&'static str; 2],
    /// Supported response types.
    response_types: [&'static str; 1],
    /// Public clients need no secret.
    token_endpoint_auth_method: &'static str,
}

impl OAuthRegistrationView {
    /// Describe a new public registration and the authentication it uses.
    pub fn new(
        client_id: String,
        client_id_issued_at: i64,
        client_name: String,
        redirect_uris: Vec<String>,
    ) -> Self {
        Self {
            client_id,
            client_id_issued_at,
            client_name,
            redirect_uris,
            grant_types: OAUTH_GRANT_TYPES,
            response_types: OAUTH_RESPONSE_TYPES,
            token_endpoint_auth_method: PUBLIC_CLIENT_AUTH,
        }
    }
}

/// The app and the redirect a person has been asked to approve.
#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OAuthClientQuery {
    /// Client identifier from the authorization request.
    pub client_id: String,
    /// Exact redirect address requested by this client.
    pub redirect_uri: String,
}

/// The outside app's identity as shown to the person.
#[derive(Debug, Serialize, ToSchema)]
pub struct OAuthClientView {
    /// Cleaned display name supplied by the app.
    pub name: String,
    /// Host of the selected HTTPS redirect, null for a local app.
    #[schema(required)]
    pub host: Option<String>,
    /// Whether Mokly checked this app and the code goes to an HTTPS redirect.
    pub verified: bool,
}

/// Public RFC 9728 metadata for the MCP resource.
#[derive(Debug, Serialize, ToSchema)]
pub struct McpResourceMetadata {
    resource: String,
    authorization_servers: [String; 1],
    scopes_supported: [&'static str; 3],
    bearer_methods_supported: [&'static str; 1],
    resource_name: &'static str,
}

impl McpResourceMetadata {
    /// Describe the MCP resource on the OAuth issuer origin.
    pub fn new(issuer: &str) -> Self {
        Self {
            resource: format!("{issuer}{MCP_RESOURCE_PATH}"),
            authorization_servers: [issuer.to_owned()],
            scopes_supported: MCP_OAUTH_SCOPES.map(Scope::as_str),
            bearer_methods_supported: ["header"],
            resource_name: "Mokly",
        }
    }
}
