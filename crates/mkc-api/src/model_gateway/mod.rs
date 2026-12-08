//! The model gateway of agent turns, its Postgres stores, the turn issuer, and
//! the source of the members' GitHub tokens.
//!
//! The API serves the `runner-sidecar` gateway of agent-runner under
//! `/gateway`. Its login store opens the sealed logins of the login routes
//! and the members' kept GitHub grants, and its revocation store lets a turn
//! token start a request only while the turn's row runs. The issuer signs one
//! turn token for each turn. The token source gives Open pull request a fresh
//! token of a member's kept grant from the gateway.

mod blocking;
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "No production path starts a turn yet.")
)]
pub(crate) mod commit_author;
pub(crate) mod composition;
mod github_logins;
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "No production path starts a turn yet.")
)]
pub(crate) mod issuer;
mod keys;
mod login_store;
mod model_logins;
pub(crate) mod renewal;
mod revocation_store;
mod token_lease;
mod token_lock;
mod token_source;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
