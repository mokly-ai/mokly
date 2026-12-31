//! Shared OAuth client lists and the MCP resource.
//!
//! `data/oauth-clients.json` lists each client, the redirects that it may use,
//! and the scopes that it may request. The server parses this text into its
//! registry, and the app reads the same file.

use crate::scopes::Scope;

/// The text of `data/oauth-clients.json`.
pub const OAUTH_CLIENTS_JSON: &str = include_str!("../data/oauth-clients.json");

/// The exact client document addresses that Mokly has checked.
pub const VERIFIED_OAUTH_CLIENTS_JSON: &str = include_str!("../data/verified-oauth-clients.json");

/// The text of `data/refused-oauth-redirect-schemes.json`.
pub const REFUSED_OAUTH_REDIRECT_SCHEMES_JSON: &str =
    include_str!("../data/refused-oauth-redirect-schemes.json");

/// The MCP resource path on the API origin.
pub const MCP_RESOURCE_PATH: &str = "/mcp";

/// The only scopes that an outside client can get, in protocol order. The app reads them from
/// `data/outside-app-scopes.json`.
pub const MCP_OAUTH_SCOPES: [Scope; 4] = [
    Scope::ProjectsRead,
    Scope::PublicationsRead,
    Scope::ReviewsRead,
    Scope::ThreadsWrite,
];
