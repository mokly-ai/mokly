//! The gateway's revocation store over the turn rows in Postgres.
//!
//! A turn token starts a request only while its turn's row holds the token's
//! digest, with no revocation and no end. So a revoked token, an ended turn,
//! an unknown turn and a token that is not the turn's own are refused. Every
//! API replica reads the same rows, so a committed revocation holds for all.
//!
//! A turn on Mokly credits also needs Mokly credits: its next request is
//! refused once the credits of its starter in its workspace are spent. The
//! store sees no route, so the Git route of such a turn is refused too.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use runner_sidecar::revocation::{RevocationStore, RevocationStoreError, VerifiedToken};
use uuid::Uuid;

use super::blocking;
use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

const CHECK_TURN: &str = "check agent turn permit";
const CHECK_CREDITS: &str = "check Mokly credits of the turn";
const REVOKE_TURN: &str = "revoke agent turn";

/// The revocation store that every API replica shares through Postgres.
pub(super) struct PostgresRevocationStore {
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
}

impl PostgresRevocationStore {
    /// Check and revoke turn tokens in `store`, at the time of `runtime`, and
    /// read the Mokly credits of a turn with `entitlements`.
    pub(super) fn new(
        store: Arc<dyn Store>,
        runtime: Arc<dyn Runtime>,
        entitlements: Arc<dyn Entitlements>,
    ) -> Self {
        Self {
            store,
            runtime,
            entitlements,
        }
    }
}

#[async_trait]
impl RevocationStore for PostgresRevocationStore {
    async fn permits(&self, token: &VerifiedToken) -> Result<bool, RevocationStoreError> {
        let Ok(id) = token.claims().turn_id.as_str().parse::<Uuid>() else {
            return Ok(false);
        };
        let digest = token.digest().to_owned();
        let on_mokly_credits = token.claims().login_id == MOKLY_CLAUDE_LOGIN_ID;
        let entitlements = self.entitlements.clone();
        let at = self.runtime.now();
        let permits = blocking::read(self.store.clone(), CHECK_TURN, move |queries| {
            let running = queries.agent_turn_permits(id, &digest)?;
            if !running || !on_mokly_credits {
                return Ok(running);
            }
            let Some(payer) = queries.agent_turn_payer(id)? else {
                return Ok(false);
            };
            entitlements
                .mokly_credits_available(queries, payer.workspace, payer.starter, at)
                .context(CHECK_CREDITS)
        })
        .await;
        log_and_convert(CHECK_TURN, permits, RevocationStoreError)
    }

    async fn revoke(&self, token: &VerifiedToken) -> Result<(), RevocationStoreError> {
        let Ok(id) = token.claims().turn_id.as_str().parse::<Uuid>() else {
            return Ok(());
        };
        let digest = token.digest().to_owned();
        let at = self.runtime.now();
        let revoked = blocking::transaction(self.store.clone(), REVOKE_TURN, move |queries| {
            queries.revoke_agent_turn(id, &digest, at)
        })
        .await;
        log_and_convert(REVOKE_TURN, revoked, RevocationStoreError)
    }
}
