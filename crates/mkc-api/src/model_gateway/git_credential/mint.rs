//! The making of a turn's new scoped token, in one blocking task that a
//! closed request does not stop.
//!
//! The task asks GitHub for the token, seals it for a new row, and keeps it
//! under a lock of the turn's row. A token that gets no row is revoked at
//! once, so no working token lives without a row. No log holds a token.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{self, TokenScope, UserTokens};
use mkc_store_interface::scoped_tokens::{KeptScopedToken, ScopedTokenKeep, ScopedTokenWrite};
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use uuid::Uuid;

use crate::model_gateway::blocking;
use crate::scoped_tokens::outcome::outcome_class;
use crate::scoped_tokens::seal::{self, TokenBinding};
use crate::secret_sealing::KeyRing;

use super::credentials::Credential;

const KEEP_TOKEN: &str = "keep the new scoped token of a turn";

/// One new scoped token of a turn, from the starter's fresh user token.
pub(super) struct Mint {
    /// The store of the turns and their scoped tokens.
    pub(super) store: Arc<dyn Store>,
    /// The clock of the write and the ID of the new row.
    pub(super) runtime: Arc<dyn Runtime>,
    /// The key ring that seals the new token.
    pub(super) keys: Arc<KeyRing>,
    /// GitHub's scoped-token and revoke calls.
    pub(super) github: Arc<dyn UserTokens>,
    /// The starter's fresh user token.
    pub(super) user_token: Secret,
    /// The digest of `user_token`, which the new row keeps.
    pub(super) user_token_digest: String,
    /// The account and the repository of the token.
    pub(super) scope: TokenScope,
    /// The turn.
    pub(super) turn: Uuid,
    /// The kept token that the request read, which the new token replaces.
    pub(super) replaces: Option<Uuid>,
}

impl Mint {
    /// Make, seal and keep the token, and give the credential that answers
    /// the request.
    pub(super) fn run(self) -> Credential {
        let scoped = match self.github.scoped(&self.user_token, self.scope) {
            Ok(scoped) => scoped,
            Err(error) => {
                self.refused(&error);
                return Credential::Unavailable;
            }
        };
        let id = self.runtime.id();
        let binding = TokenBinding {
            id,
            turn: self.turn,
        };
        let Ok(sealed) = seal::seal(&self.keys, binding, &scoped.token) else {
            tracing::error!(turn_id = %self.turn, "a new scoped GitHub token could not be sealed");
            self.revoke(&scoped.token);
            return Credential::Unavailable;
        };
        let write = ScopedTokenWrite {
            id,
            turn_id: self.turn,
            secret_key_id: sealed.key_id,
            secret: sealed.bytes,
            user_token_digest: self.user_token_digest.clone(),
            expires_at: scoped.expires_at,
            replaces: self.replaces,
            at: self.runtime.now(),
        };
        let kept = blocking::transact(self.store.as_ref(), |queries| {
            queries.keep_scoped_token(&write)
        });
        match log_and_convert(KEEP_TOKEN, kept, ()) {
            Ok(ScopedTokenKeep::Kept) => Credential::Token(scoped.token),
            Ok(ScopedTokenKeep::Preceded(kept)) => self.open(&kept),
            Ok(ScopedTokenKeep::TurnEnded) => Credential::InvalidTurn,
            Ok(ScopedTokenKeep::NoTurn) => {
                tracing::error!(
                    token_id = %id,
                    turn_id = %self.turn,
                    "a new scoped GitHub token has no turn and was revoked at once"
                );
                self.revoke(&scoped.token);
                Credential::InvalidTurn
            }
            Err(()) => {
                tracing::error!(
                    token_id = %id,
                    turn_id = %self.turn,
                    "a new scoped GitHub token could not be kept and was revoked at once"
                );
                self.revoke(&scoped.token);
                Credential::Unavailable
            }
        }
    }

    /// Log GitHub's refusal of the scoped call with its class.
    fn refused(&self, error: &user_tokens::Error) {
        let outcome = outcome_class(error);
        match error {
            user_tokens::Error::UserTokenRefused => tracing::warn!(
                turn_id = %self.turn,
                outcome,
                "GitHub refused the user token of a kept grant"
            ),
            _ => tracing::warn!(
                turn_id = %self.turn,
                outcome,
                "GitHub refused a scoped token for a turn"
            ),
        }
    }

    /// Revoke a new token that has no row; a failed revoke leaves it to its
    /// own expiry.
    fn revoke(&self, token: &Secret) {
        if let Err(error) = self.github.revoke(token) {
            tracing::error!(
                turn_id = %self.turn,
                outcome = outcome_class(&error),
                "a scoped GitHub token with no row could not be revoked"
            );
        }
    }

    /// Open the token that another request of the turn kept first.
    fn open(&self, kept: &KeptScopedToken) -> Credential {
        let binding = TokenBinding {
            id: kept.id,
            turn: self.turn,
        };
        match seal::open(&self.keys, binding, &kept.secret_key_id, &kept.secret) {
            Some(token) => Credential::Token(token),
            None => {
                tracing::error!(
                    token_id = %kept.id,
                    turn_id = %self.turn,
                    "a turn's kept scoped GitHub token could not be opened"
                );
                Credential::Unavailable
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/mint_tests.rs"]
mod tests;
