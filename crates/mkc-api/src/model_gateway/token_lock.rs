//! The rotation right of a GitHub login and its compare-and-write save.
//!
//! A save locks the grant's row and writes the new tokens only while the
//! grant exists with no refusal mark, this right holds its lease, and the
//! stored tokens are the ones that the save replaces. Otherwise it writes
//! nothing and reports the save as superseded. It returns after the commit,
//! and keeps the lease. A failed save keeps the right for another attempt,
//! but only until the lease ends, five minutes after the take. When a
//! database outage lasts past that end, another replica can take the lease.
//! Its refresh with the spent refresh token is refused, the grant is marked,
//! and the member signs in again.

use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_store_interface::error::{self, ErrorResultExt};
use mkc_store_interface::github_token::GitHubTokenRotation;
use mkc_store_interface::store::Queries;
use mkc_store_pg::store_error::log_and_convert;
use runner_sidecar::logins::{LoginStoreError, TokenLock, Tokens};
use uuid::Uuid;

use crate::github_grant::{self, GrantBinding};
use crate::secret_sealing::KeyRing;

use super::blocking;
use super::token_lease::Lease;

const SAVE_TOKENS: &str = "save rotated GitHub login";

/// The outcome of one save.
enum Saved {
    Written,
    Superseded,
    Unopened,
}

/// The rotation right of one GitHub login. Dropping it releases its lease.
pub(super) struct GitHubTokenLock {
    lease: Lease,
    keys: Arc<KeyRing>,
    runtime: Arc<dyn Runtime>,
}

impl GitHubTokenLock {
    /// Hold `lease` as the right, and seal the saved tokens with `keys`.
    pub(super) fn new(lease: Lease, keys: Arc<KeyRing>, runtime: Arc<dyn Runtime>) -> Self {
        Self {
            lease,
            keys,
            runtime,
        }
    }
}

#[async_trait]
impl TokenLock for GitHubTokenLock {
    async fn save(&mut self, expected: &Tokens, tokens: &Tokens) -> Result<(), LoginStoreError> {
        let (id, holder) = (self.lease.id(), self.lease.holder());
        let keys = self.keys.clone();
        let (expected, tokens) = (expected.clone(), tokens.clone());
        let at = self.runtime.now();
        let saved =
            blocking::transaction(self.lease.store().clone(), SAVE_TOKENS, move |queries| {
                let rotation = Rotation {
                    id,
                    holder,
                    keys: &keys,
                    expected: &expected,
                    tokens: &tokens,
                };
                rotation.save(queries, at)
            })
            .await;
        match log_and_convert(SAVE_TOKENS, saved, LoginStoreError::Unavailable)? {
            Saved::Written => Ok(()),
            Saved::Superseded => Err(LoginStoreError::Superseded),
            Saved::Unopened => {
                tracing::error!(
                    operation = SAVE_TOKENS,
                    "stored GitHub login could not be opened"
                );
                Err(LoginStoreError::Superseded)
            }
        }
    }
}

/// One compare-and-write of a grant's tokens.
struct Rotation<'a> {
    id: Uuid,
    holder: Uuid,
    keys: &'a KeyRing,
    expected: &'a Tokens,
    tokens: &'a Tokens,
}

impl Rotation<'_> {
    /// Lock the grant's row, compare, and write the sealed new tokens.
    fn save(&self, queries: &mut dyn Queries, at: DateTime<Utc>) -> error::Result<Saved> {
        let Some(stored) = queries.lock_github_token(self.id)? else {
            return Ok(Saved::Superseded);
        };
        if stored.refused || stored.lease_holder != Some(self.holder) {
            return Ok(Saved::Superseded);
        }
        let Some(current) = github_grant::open(self.keys, &stored) else {
            return Ok(Saved::Unopened);
        };
        if current != *self.expected {
            return Ok(Saved::Superseded);
        }
        let sealed = github_grant::seal(self.keys, GrantBinding::of(&stored), self.tokens)
            .context("seal rotated GitHub login")?;
        let written = queries.rotate_github_token(&GitHubTokenRotation {
            id: self.id,
            secret_key_id: sealed.key_id,
            secret: sealed.bytes,
            at,
        })?;
        Ok(if written {
            Saved::Written
        } else {
            Saved::Superseded
        })
    }
}
