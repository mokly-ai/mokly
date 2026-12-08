//! The scoped GitHub tokens of agent turns: their seal, and the loop that
//! revokes each token that its turn no longer needs.
//!
//! A scoped token is a token from GitHub's scoped-token call, made from the
//! turn starter's user token for the repository of the turn's branch. Its row
//! keeps it sealed with the key ring of `MKC_SECRET_KEYS` until the revoke
//! loop closes the row and drops the sealed token.

pub(crate) mod outcome;
pub(crate) mod revoke_loop;
pub(crate) mod revoker;
pub(crate) mod seal;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
