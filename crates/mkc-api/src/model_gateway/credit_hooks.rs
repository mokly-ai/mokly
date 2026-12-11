//! The gateway's request hooks: the hold of Mokly credits before each model
//! request of a turn on Mokly credits.
//!
//! A turn on a personal or a workspace login takes no hold. A Claude message
//! request of a turn on Mokly credits holds its largest cost for the turn's
//! payer, or it is refused: while the payer's credits are spent, while the
//! payer's other requests hold each credit that is left, or when its body
//! does not bound its cost. Each other request of such a turn, its token count
//! requests included, takes no hold and is refused while the credits are
//! spent. The turn's Git requests go to the API's own Git credential route in
//! front of the gateway, so they reach no hook. The end of a held request
//! whose answer gives no usage record ends its hold; the usage sink ends the
//! hold of a 2xx answer.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use async_trait::async_trait;
use axum::body::Bytes;
use mkc_auth::runtime::Runtime;
use mkc_billing::agent_usage::{CreditHold, CreditHoldRequest, largest_request_cost};
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use runner_sidecar::hooks::{
    RequestEnd, RequestHooks, RequestId, RequestRefusal, RequestStart, Route,
};
use uuid::Uuid;

use crate::agent_turns::credits::CreditTurnStop;

use super::blocking;
use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

const READ_BODY: &str = "read the price inputs of a request";
const HOLD_CREDITS: &str = "hold Mokly credits of a request";
const CHECK_CREDITS: &str = "check Mokly credits of a request";
const END_HOLD: &str = "end the Mokly credit hold of a request";

/// The hooks that hold Mokly credits for the requests of this API replica.
pub(super) struct MoklyCreditHooks {
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
    turns: Arc<dyn CreditTurnStop>,
    /// The requests of this replica whose hold no end has ended yet.
    held: Mutex<HashSet<RequestId>>,
}

impl MoklyCreditHooks {
    /// Hold and end holds in `store` with `entitlements`, at the time of
    /// `runtime`.
    pub(super) fn new(
        store: Arc<dyn Store>,
        runtime: Arc<dyn Runtime>,
        entitlements: Arc<dyn Entitlements>,
        turns: Arc<dyn CreditTurnStop>,
    ) -> Self {
        Self {
            store,
            runtime,
            entitlements,
            turns,
            held: Mutex::default(),
        }
    }

    /// Hold the largest cost of the Claude message request `id` of `turn`.
    async fn hold(&self, id: RequestId, turn: Uuid, body: Bytes) -> Result<(), RequestRefusal> {
        let cost = blocking::compute(READ_BODY, move || largest_request_cost(&body)).await;
        let cost = match log_and_convert(READ_BODY, cost, RequestRefusal::Unavailable)? {
            Ok(cost) => cost,
            Err(cause) => {
                tracing::warn!(cause = cause.as_str(), "mokly credits request refused");
                return Err(RequestRefusal::Refused);
            }
        };
        let request_id = Uuid::from_u128(id.as_u128());
        let entitlements = self.entitlements.clone();
        let at = self.runtime.now();
        let held = blocking::transaction(self.store.clone(), HOLD_CREDITS, move |queries| {
            let Some(payer) = queries.agent_turn_payer(turn)? else {
                return Ok(None);
            };
            let request = CreditHoldRequest {
                request_id,
                turn_id: turn,
                organization: payer.workspace,
                payer: payer.starter,
                largest_cost_nanocents: cost,
                at,
            };
            entitlements
                .hold_mokly_credits(queries, &request)
                .context(HOLD_CREDITS)
                .map(Some)
        })
        .await;
        match log_and_convert(HOLD_CREDITS, held, RequestRefusal::Unavailable)? {
            Some(CreditHold::Held(_)) => {
                self.held_requests().insert(id);
                Ok(())
            }
            Some(CreditHold::Busy) => Err(RequestRefusal::Busy),
            Some(CreditHold::Spent) | None => self.refuse_spent(turn).await,
        }
    }

    /// Refuse a request of `turn` that takes no hold while its credits are
    /// spent.
    async fn check(&self, turn: Uuid) -> Result<(), RequestRefusal> {
        let entitlements = self.entitlements.clone();
        let at = self.runtime.now();
        let available = blocking::read(self.store.clone(), CHECK_CREDITS, move |queries| {
            let Some(payer) = queries.agent_turn_payer(turn)? else {
                return Ok(false);
            };
            entitlements
                .mokly_credits_available(queries, payer.workspace, payer.starter, at)
                .context(CHECK_CREDITS)
        })
        .await;
        if log_and_convert(CHECK_CREDITS, available, RequestRefusal::Unavailable)? {
            Ok(())
        } else {
            self.refuse_spent(turn).await
        }
    }

    async fn refuse_spent(&self, turn: Uuid) -> Result<(), RequestRefusal> {
        if self.turns.stop_for_spent_credits(turn).await.is_err() {
            tracing::warn!(turn_id = %turn, "could not stop an agent turn on spent Mokly credits");
        }
        Err(RequestRefusal::Refused)
    }

    fn held_requests(&self) -> MutexGuard<'_, HashSet<RequestId>> {
        self.held.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[async_trait]
impl RequestHooks for MoklyCreditHooks {
    async fn start(&self, request: RequestStart) -> Result<(), RequestRefusal> {
        if request.claims.login_id != MOKLY_CLAUDE_LOGIN_ID {
            return Ok(());
        }
        let Ok(turn) = request.claims.turn_id.as_str().parse::<Uuid>() else {
            return Err(RequestRefusal::Refused);
        };
        if request.route == Route::ClaudeMessages {
            self.hold(request.id, turn, request.body).await
        } else {
            self.check(turn).await
        }
    }

    async fn end(&self, end: RequestEnd) {
        if !self.held_requests().remove(&end.id) || end.records_usage {
            return;
        }
        let request = Uuid::from_u128(end.id.as_u128());
        let ended = blocking::transaction(self.store.clone(), END_HOLD, move |queries| {
            queries.delete_agent_credit_hold(request)
        })
        .await;
        log_and_convert(END_HOLD, ended, ()).ok();
    }
}
