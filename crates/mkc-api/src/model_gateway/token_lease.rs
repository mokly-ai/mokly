//! The rotation lease of a grant: one holder at a time across every replica.
//!
//! A lease is a random holder ID and an end five minutes after the take, kept
//! on the grant's row, so it outlives a short database outage. The right
//! holds only until that end: when an outage lasts past it, another replica
//! can take the lease while a failed save still waits. Its refresh with the
//! spent refresh token is refused, the grant is marked, and the member signs
//! in again.
//!
//! A take is one conditional update that succeeds when no lease holds the
//! unmarked grant or the lease has passed its end. A wait reads again after a
//! delay that grows to at most one second, until it takes the lease; the
//! gateway stops it at its own limit. A taken lease gives itself back when it
//! is dropped, also when the wait that took it was stopped before it could
//! hand it over.

use std::sync::Arc;
use std::time::Duration;

use chrono::TimeDelta;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use runner_sidecar::logins::{LoginStoreError, TokenLock};
use tokio::runtime::Handle;
use uuid::Uuid;

use super::blocking;
use super::github_logins::grant_id;
use super::login_store::PostgresLoginStore;
use super::token_lock::GitHubTokenLock;

const TAKE_LEASE: &str = "take GitHub login lease";
const RELEASE_LEASE: &str = "release GitHub login lease";

/// The time from a take to the end of its lease.
const LEASE_TERM: TimeDelta = TimeDelta::minutes(5);
/// The delay before the second take of a wait.
const FIRST_DELAY: Duration = Duration::from_millis(25);
/// The longest delay between two takes of a wait.
const LONGEST_DELAY: Duration = Duration::from_secs(1);

/// The state of a grant that one take found.
enum Found {
    Taken,
    Held,
    Gone,
}

/// The result of one take.
enum Attempt {
    Taken(Lease),
    Held,
    Gone,
}

impl PostgresLoginStore {
    /// Wait for the lease of the grant `id`, and give it as the rotation right.
    ///
    /// A grant that is absent or marked, or a store with no GitHub login,
    /// reports the login as superseded.
    pub(super) async fn lock_github_tokens(
        &self,
        id: &str,
    ) -> Result<Box<dyn TokenLock>, LoginStoreError> {
        let (Some(_), Some(id)) = (&self.github, grant_id(id)) else {
            return Err(LoginStoreError::Superseded);
        };
        let holder = self.runtime.id();
        let mut delay = FIRST_DELAY;
        loop {
            match self.take(id, holder).await? {
                Attempt::Taken(lease) => {
                    let lock = GitHubTokenLock::new(lease, self.keys.clone(), self.runtime.clone());
                    return Ok(Box::new(lock));
                }
                Attempt::Gone => return Err(LoginStoreError::Superseded),
                Attempt::Held => {}
            }
            tokio::time::sleep(delay).await;
            delay = (delay * 2).min(LONGEST_DELAY);
        }
    }

    /// Try once to take the lease of the grant `id` for `holder`.
    ///
    /// The blocking task builds the lease after its transaction commits. When
    /// the caller drops this future first, Tokio drops the task's lease, which
    /// gives it back.
    async fn take(&self, id: Uuid, holder: Uuid) -> Result<Attempt, LoginStoreError> {
        let now = self.runtime.now();
        let Some(until) = now.checked_add_signed(LEASE_TERM) else {
            return Err(LoginStoreError::Unavailable);
        };
        let store = self.store.clone();
        let attempt = tokio::task::spawn_blocking(move || {
            let found = blocking::transact(store.as_ref(), |queries| {
                if queries.take_github_token_lease(id, holder, now, until)? {
                    return Ok(Found::Taken);
                }
                let present = queries
                    .github_token(id)?
                    .is_some_and(|grant| !grant.refused);
                Ok(if present { Found::Held } else { Found::Gone })
            })?;
            Ok(match found {
                Found::Taken => Attempt::Taken(Lease { store, id, holder }),
                Found::Held => Attempt::Held,
                Found::Gone => Attempt::Gone,
            })
        })
        .await
        .context(TAKE_LEASE)
        .and_then(|attempt| attempt);
        log_and_convert(TAKE_LEASE, attempt, LoginStoreError::Unavailable)
    }
}

/// A taken rotation lease, which gives itself back when dropped.
pub(super) struct Lease {
    store: Arc<dyn Store>,
    id: Uuid,
    holder: Uuid,
}

impl Lease {
    /// The store that holds the grant.
    pub(super) fn store(&self) -> &Arc<dyn Store> {
        &self.store
    }

    /// The grant.
    pub(super) fn id(&self) -> Uuid {
        self.id
    }

    /// The random ID of this holder.
    pub(super) fn holder(&self) -> Uuid {
        self.holder
    }
}

impl Drop for Lease {
    /// Clear the lease where this holder still holds it.
    ///
    /// The release runs on the blocking pool of the current runtime, or on
    /// this thread when no runtime exists. A failed release is logged; the
    /// lease then ends at its end time.
    fn drop(&mut self) {
        let store = self.store.clone();
        let (id, holder) = (self.id, self.holder);
        let release = move || {
            let released = blocking::transact(store.as_ref(), |queries| {
                queries.release_github_token_lease(id, holder)
            });
            log_and_convert(RELEASE_LEASE, released, ()).unwrap_or_default();
        };
        match Handle::try_current() {
            Ok(runtime) => {
                runtime.spawn_blocking(release);
            }
            Err(_) => release(),
        }
    }
}
