//! One pass of the revoke loop of the turns' scoped GitHub tokens.
//!
//! A pass claims the open tokens that are due for a revoke, then settles each
//! one outside any transaction. A token past GitHub's expiry closes with no
//! call. A token with no expiry closes once it is 8 hours old, because
//! GitHub's user tokens live 8 hours. Every other token is revoked at GitHub.
//! A failed revoke is tried again after a pause that starts at 5 seconds and
//! doubles to at most 5 minutes. No log holds a token.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_github_interface::user_tokens::{self, Revocation, UserTokens};
use mkc_store_interface::scoped_tokens::{ClaimedScopedToken, ScopedTokenClose};
use mkc_store_interface::store::{Callback, Store};
use mkc_store_pg::store_error::log_and_convert;

use crate::secret_sealing::KeyRing;

use super::seal::{self, TokenBinding};

const CLAIM_TOKENS: &str = "claim scoped GitHub tokens";
const CLOSE_TOKEN: &str = "close scoped GitHub token";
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

/// One pass of the revoke loop.
pub(crate) trait ScopedTokenRevoker: Send + Sync {
    /// Claim the tokens that are due at the runtime's time, and close or
    /// delay each one.
    fn run_once(&self);
}

/// The revoker over the token rows in Postgres and GitHub's revoke call.
pub(crate) struct DatabaseScopedTokenRevoker {
    /// The store of the token rows.
    pub(crate) store: Arc<dyn Store>,
    /// The clock of each claim, decision and write.
    pub(crate) runtime: Arc<dyn Runtime>,
    /// The key ring that opens the sealed tokens.
    pub(crate) keys: Arc<KeyRing>,
    /// GitHub's revoke call with the App's client credentials.
    pub(crate) github: Arc<dyn UserTokens>,
}

/// How a claimed token ends one pass.
#[derive(Clone, Copy)]
enum Settlement {
    /// The row closes for this reason, and its sealed token goes.
    Close(ScopedTokenClose),
    /// The revoke failed; it is tried again at `due_at`.
    Delay {
        attempts: i32,
        due_at: DateTime<Utc>,
    },
}

/// The revoker of an API with both its GitHub settings and the key ring of
/// `MKC_SECRET_KEYS`, or `None` without either.
pub(crate) fn compose(
    github: Option<Arc<dyn UserTokens>>,
    keys: Option<Arc<KeyRing>>,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
) -> Option<Arc<dyn ScopedTokenRevoker>> {
    let (Some(github), Some(keys)) = (github, keys) else {
        return None;
    };
    Some(Arc::new(DatabaseScopedTokenRevoker {
        store,
        runtime,
        keys,
        github,
    }))
}

impl ScopedTokenRevoker for DatabaseScopedTokenRevoker {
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
            return Settlement::Close(ScopedTokenClose::Expired);
        }
        if token.expires_at.is_none() && now.signed_duration_since(token.created_at) >= ABANDON_AGE
        {
            tracing::error!(
                token_id = %token.id,
                turn_id = %token.turn_id,
                "scoped GitHub token with no expiry abandoned after 8 hours"
            );
            return Settlement::Close(ScopedTokenClose::Abandoned);
        }
        let binding = TokenBinding {
            id: token.id,
            turn: token.turn_id,
        };
        let Some(secret) = seal::open(&self.keys, binding, &token.secret_key_id, &token.secret)
        else {
            tracing::error!(
                token_id = %token.id,
                turn_id = %token.turn_id,
                "scoped GitHub token could not be opened and was abandoned"
            );
            return Settlement::Close(ScopedTokenClose::Abandoned);
        };
        match self.github.revoke(&secret) {
            Ok(Revocation::Revoked) => Settlement::Close(ScopedTokenClose::Revoked),
            Ok(Revocation::Gone) => Settlement::Close(ScopedTokenClose::Gone),
            Err(error) => {
                let attempts = token.revoke_attempts.saturating_add(1);
                let due_at = self
                    .runtime
                    .now()
                    .checked_add_signed(backoff(token.revoke_attempts))
                    .unwrap_or(DateTime::<Utc>::MAX_UTC);
                tracing::warn!(
                    token_id = %token.id,
                    turn_id = %token.turn_id,
                    outcome = outcome(&error),
                    attempts,
                    "scoped GitHub token revoke failed and waits for a retry"
                );
                Settlement::Delay { attempts, due_at }
            }
        }
    }

    /// Write how `token` ended the pass. A failed write is logged, and the
    /// token is due again when its claim ends.
    fn save(&self, token: &ClaimedScopedToken, settlement: Settlement) {
        let at = self.runtime.now();
        let (operation, saved) = match settlement {
            Settlement::Close(reason) => (
                CLOSE_TOKEN,
                self.store.transaction(&mut Callback(&mut |queries| {
                    queries.close_scoped_token(token.id, at, reason)
                })),
            ),
            Settlement::Delay { attempts, due_at } => (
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

/// The class of a failed revoke, as its warning names it.
fn outcome(error: &user_tokens::Error) -> &'static str {
    match error {
        user_tokens::Error::UserTokenRefused => "user_token_refused",
        user_tokens::Error::RequestRefused { .. } => "request_refused",
        user_tokens::Error::ClientRefused => "client_refused",
        user_tokens::Error::RateLimited { .. } => "rate_limited",
        user_tokens::Error::Unavailable => "unavailable",
        user_tokens::Error::Internal(_) => "internal",
    }
}
