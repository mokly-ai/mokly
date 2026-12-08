//! The model gateway of agent turns, its Postgres stores, the turn issuer, the
//! source of the members' GitHub tokens, and the API's Git credential route.
//!
//! The API serves the `runner-sidecar` gateway of agent-runner under
//! `/gateway`. Its login store opens the sealed logins of the login routes,
//! the members' kept GitHub grants and Mokly's own key, and its revocation
//! store lets a turn token start a request only while the turn's row runs and,
//! on Mokly credits, while the turn's credits last. Its usage sink charges each
//! answer of a turn on Mokly credits. The issuer signs one turn token for each
//! turn. The token source gives Open pull request and the Git credential route
//! a fresh token of a member's kept grant from the gateway. The Git credential
//! route answers each running turn's own scoped GitHub token in front of the
//! gateway.

mod blocking;
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "No production path starts a turn yet.")
)]
pub(crate) mod commit_author;
pub(crate) mod composition;
mod git_credential;
mod github_logins;
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "No production path starts a turn yet.")
)]
pub(crate) mod issuer;
mod keys;
mod login_store;
mod model_logins;
mod mokly_keys;
pub(crate) mod renewal;
mod revocation_store;
mod token_digest;
mod token_lease;
mod token_lock;
mod token_source;
mod turn_credits;
mod usage_sink;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
