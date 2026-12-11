//! mkc-auth platform boundary.

#![warn(unreachable_pub)]

pub mod api_keys;
mod desktop_grant;
mod desktop_grant_policy;
pub mod error;
pub mod identity;
mod links;
pub mod oauth;
pub mod oauth_access;
pub mod oauth_clients;
mod oauth_tokens;
mod preview;
pub mod preview_verifier;
pub mod project_access;
pub mod prune;
pub mod runtime;
pub mod scopes;
pub mod service;
pub mod session_policy;
mod sessions;
mod transaction;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
