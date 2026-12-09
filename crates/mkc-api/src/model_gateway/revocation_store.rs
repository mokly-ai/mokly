//! The gateway's revocation store over the turn rows in Postgres.
//!
//! A turn token starts a request only while its turn's row holds the token's
//! digest, with no revocation and no end. So a revoked token, an ended turn,
//! an unknown turn and a token that is not the turn's own are refused. Every
//! API replica reads the same rows, so a committed revocation holds for all.
//!
//! A turn on Mokly credits also needs Mokly credits: its next request is
//! refused once the credits of its starter in its workspace are spent. The
//! store sees no route, so the gateway's Git route of such a turn is refused
//! too, and the API's Git credential route applies the same rule.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use runner_sidecar::revocation::{RevocationStore, RevocationStoreError, VerifiedToken};
use uuid::Uuid;

use super::blocking;
use super::turn_credits::credits_allow_turn;

const CHECK_TURN: &str = "check agent turn permit";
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
        let login_id = token.claims().login_id.clone();
        let entitlements = self.entitlements.clone();
        let at = self.runtime.now();
        let permits = blocking::read(self.store.clone(), CHECK_TURN, move |queries| {
            if !queries.agent_turn_permits(id, &digest)? {
                return Ok(false);
            }
            credits_allow_turn(queries, entitlements.as_ref(), id, &login_id, at)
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
