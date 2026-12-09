//! One pass of the revoke loop of the turns' scoped GitHub tokens.
//!
//! A pass claims the tokens that are due for a revoke, then settles each one
//! outside any transaction and deletes its row. A token past GitHub's expiry
//! is settled with no call. A token with no expiry is settled once it is 8
//! hours old, because GitHub's user tokens live 8 hours. Every other token is
//! revoked at GitHub, and GitHub's revoke or its "not found" settles it. A
//! failed revoke keeps the row and is tried again after a pause that starts
//! at 5 seconds and doubles to at most 5 minutes. A token that the key ring
//! cannot open waits in the same way, because another replica may hold its
//! key. No log holds a token.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_github_interface::user_tokens::{Revocation, UserTokens};
use mkc_store_interface::scoped_tokens::ClaimedScopedToken;
use mkc_store_interface::store::{Callback, Store};
use mkc_store_pg::store_error::log_and_convert;

use crate::polling_loop::WorkerPass;
use crate::secret_sealing::KeyRing;

use super::outcome::outcome_class;
use super::seal::{self, TokenBinding};

const CLAIM_TOKENS: &str = "claim scoped GitHub tokens";
const DELETE_TOKEN: &str = "delete scoped GitHub token";
const DELAY_TOKEN: &str = "delay scoped GitHub token revoke";

/// The most tokens that one pass claims.
const CLAIM_LIMIT: i64 = 20;
/// How long a claim holds its tokens from other passes.
const CLAIM_LENGTH: TimeDelta = TimeDelta::minutes(1);
/// The age at which a token with no expiry closes, the lifetime of a user token.
const ABANDON_AGE: TimeDelta = TimeDelta::hours(8);
/// The pause after the first failed revoke.
const FIRST_DELAY: TimeDelta = TimeDelta::seconds(5);
/// The longest pause between two revokes.
const LONGEST_DELAY: TimeDelta = TimeDelta::minutes(5);

/// The revoker over the token rows in Postgres and GitHub's revoke call.
///
/// Each pass claims the tokens that are due at the runtime's time, and
/// deletes or delays the row of each one.
pub(super) struct DatabaseScopedTokenRevoker {
    /// The store of the token rows.
    pub(super) store: Arc<dyn Store>,
    /// The clock of each claim and decision.
    pub(super) runtime: Arc<dyn Runtime>,
    /// The key ring that opens the sealed tokens.
    pub(super) keys: Arc<KeyRing>,
    /// GitHub's revoke call with the App's client credentials.
    pub(super) github: Arc<dyn UserTokens>,
}

/// How a claimed token ends one pass.
#[derive(Clone, Copy)]
enum Settlement {
    /// The token is settled, so its row and its sealed token go.
    Delete,
    /// The token was not revoked in this pass, so it is tried again.
    Delay(Retry),
}

/// The next try of a token whose revoke failed or could not run.
#[derive(Clone, Copy)]
struct Retry {
    /// The failed tries so far, the last one included.
    attempts: i32,
    /// The time of the next try.
    due_at: DateTime<Utc>,
}

/// The revoker of the tokens that `keys` sealed, with GitHub's revoke call of
/// `github`, as the pass of the revoke loop, or `None` without the API's
/// GitHub settings.
pub(crate) fn compose(
    github: Option<Arc<dyn UserTokens>>,
    keys: Arc<KeyRing>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
) -> Option<Arc<dyn WorkerPass>> {
    let github = github?;
    Some(Arc::new(DatabaseScopedTokenRevoker {
        store,
        runtime,
        keys,
        github,
    }))
}

impl WorkerPass for DatabaseScopedTokenRevoker {
    fn run_once(&self) {
        let now = self.runtime.now();
        let until = now
            .checked_add_signed(CLAIM_LENGTH)
            .unwrap_or(DateTime::<Utc>::MAX_UTC);
        let mut claimed = Vec::new();
        let result = self.store.transaction(&mut Callback(&mut |queries| {
            claimed = queries.claim_scoped_tokens(now, until, CLAIM_LIMIT)?;
            Ok(())
        }));
        if log_and_convert(CLAIM_TOKENS, result, ()).is_err() {
            return;
        }
        for token in &claimed {
            let settlement = self.settle(token);
            self.save(token, settlement);
        }
    }
}

impl DatabaseScopedTokenRevoker {
    /// Decide how `token` ends this pass, with at most one revoke call.
    fn settle(&self, token: &ClaimedScopedToken) -> Settlement {
        let now = self.runtime.now();
        if let Some(expires_at) = token.expires_at
            && expires_at <= now
        {
            if token.revoke_attempts > 0 {
                tracing::error!(
                    token_id = %token.id,
                    turn_id = %token.turn_id,
                    "scoped GitHub token lived to its expiry after failed revokes"
                );
            }
            return Settlement::Delete;
        }
        if token.expires_at.is_none() && now.signed_duration_since(token.created_at) >= ABANDON_AGE
        {
            tracing::error!(
                token_id = %token.id,
                turn_id = %token.turn_id,
                "scoped GitHub token with no expiry abandoned after 8 hours"
            );
            return Settlement::Delete;
        }
        let binding = TokenBinding {
            id: token.id,
            turn: token.turn_id,
        };
        let Some(secret) = seal::open(&self.keys, binding, &token.secret_key_id, &token.secret)
        else {
            let retry = self.retry(token);
            tracing::warn!(
                token_id = %token.id,
                turn_id = %token.turn_id,
                attempts = retry.attempts,
                "scoped GitHub token could not be opened and waits for a retry"
            );
            return Settlement::Delay(retry);
        };
        match self.github.revoke(&secret) {
            Ok(Revocation::Revoked | Revocation::Gone) => Settlement::Delete,
            Err(error) => {
                let retry = self.retry(token);
                tracing::warn!(
                    token_id = %token.id,
                    turn_id = %token.turn_id,
                    outcome = outcome_class(&error),
                    attempts = retry.attempts,
                    "scoped GitHub token revoke failed and waits for a retry"
                );
                Settlement::Delay(retry)
            }
        }
    }

    /// The next try of `token` after one more failure, due after the backoff
    /// of its earlier failures.
    fn retry(&self, token: &ClaimedScopedToken) -> Retry {
        let due_at = self
            .runtime
            .now()
            .checked_add_signed(backoff(token.revoke_attempts))
            .unwrap_or(DateTime::<Utc>::MAX_UTC);
        Retry {
            attempts: token.revoke_attempts.saturating_add(1),
            due_at,
        }
    }

    /// Write how `token` ended the pass. A failed write is logged, and the
    /// token is due again when its claim ends.
    fn save(&self, token: &ClaimedScopedToken, settlement: Settlement) {
        let (operation, saved) = match settlement {
            Settlement::Delete => (
                DELETE_TOKEN,
                self.store.transaction(&mut Callback(&mut |queries| {
                    queries.delete_scoped_token(token.id)
                })),
            ),
            Settlement::Delay(Retry { attempts, due_at }) => (
                DELAY_TOKEN,
                self.store.transaction(&mut Callback(&mut |queries| {
                    queries.delay_scoped_token(token.id, attempts, due_at)
                })),
            ),
        };
        log_and_convert(operation, saved, ()).unwrap_or_default();
    }
}

/// The pause before the next revoke after `earlier` failed revokes: 5 seconds,
/// doubled for each earlier failure, at most 5 minutes.
fn backoff(earlier: i32) -> TimeDelta {
    let doublings = earlier.clamp(0, 6);
    FIRST_DELAY
        .checked_mul(1 << doublings)
        .map_or(LONGEST_DELAY, |delay| delay.min(LONGEST_DELAY))
}
