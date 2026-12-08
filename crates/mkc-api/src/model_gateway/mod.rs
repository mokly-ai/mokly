//! The model gateway of agent turns, its Postgres stores, and the turn issuer.
//!
//! The API serves the `runner-sidecar` gateway of agent-runner under
//! `/gateway`. Its login store opens the sealed logins of the login routes,
//! and its revocation store lets a turn token start a request only while the
//! turn's row runs. The issuer signs one turn token for each turn.

mod blocking;
pub(crate) mod composition;
#[cfg_attr(
    not(test),
    expect(
        dead_code,
        reason = "Milestone 11 calls the issuer when it starts a turn."
    )
)]
pub(crate) mod issuer;
mod keys;
mod login_store;
pub(crate) mod renewal;
mod revocation_store;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
