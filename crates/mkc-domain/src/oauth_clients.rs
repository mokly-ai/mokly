//! The registered OAuth clients, as one public file.
//!
//! `data/oauth-clients.json` lists each client, the redirects that it may use,
//! and the scopes that it may request. The server parses this text into its
//! registry, and the app reads the same file.

/// The text of `data/oauth-clients.json`.
pub const OAUTH_CLIENTS_JSON: &str = include_str!("../data/oauth-clients.json");
