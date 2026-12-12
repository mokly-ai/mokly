//! The usage sink that charges each answer of a turn on Mokly credits.
//!
//! The sink meters Mokly's own key only, so the gateway reads a cut answer to
//! its end only for a turn on Mokly credits. Each record charges once, at the
//! answer's list price, the credits that the hold of its request took, at the
//! time of the request's start, and ends that hold in the same transaction,
//! as "The End Of A Hold" of `docs/protocol/cloud/agent-credit-holds.md` says,
//! also after a delete of the project or the workspace. A record with no hold
//! charges the turn's workspace and its session starter. Mokly counts no use
//! of a personal or a workspace login.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_billing::agent_usage::{self, ModelAgent};
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;
use runner_protocol::turns::Agent;
use runner_sidecar::usage::{ModelUsage, UsageSink, UsageSinkError};
use uuid::Uuid;

use super::blocking;
use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

const CHARGE_USAGE: &str = "charge agent usage";

/// The sink that charges the answers of Mokly's own key to the turn's payer.
pub(super) struct MoklyUsageSink {
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
}

impl MoklyUsageSink {
    /// Charge in `store` with `entitlements`, at the time and with the entry
    /// IDs of `runtime`.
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

/// Why the sink charged no answer. Each cause logs a fixed text.
#[derive(Clone, Copy)]
enum Uncharged {
    /// The record names a turn that is not a UUID, or another agent than Claude.
    InvalidRecord,
    /// No hold, turn row, session or project names the payer of the answer.
    UnknownTurn,
    /// The store or the charge failed; the store error is logged on its own.
    ChargeFailed,
}

impl Uncharged {
    fn as_str(self) -> &'static str {
        match self {
            Self::InvalidRecord => "invalid record",
            Self::UnknownTurn => "unknown turn",
            Self::ChargeFailed => "charge failed",
        }
    }

    /// Log the cause with no value of the record, and fail the record.
    fn fail(self) -> UsageSinkError {
        tracing::error!(cause = self.as_str(), "agent usage not charged");
        UsageSinkError
    }
}

#[async_trait]
impl UsageSink for MoklyUsageSink {
    fn meters(&self, login_id: &str) -> bool {
        login_id == MOKLY_CLAUDE_LOGIN_ID
    }

    async fn record(&self, usage: ModelUsage) -> Result<(), UsageSinkError> {
        let Ok(turn) = usage.turn_id.as_str().parse::<Uuid>() else {
            return Err(Uncharged::InvalidRecord.fail());
        };
        let request = Uuid::from_u128(usage.request_id.as_u128());
        let Some(usage) = billed(usage) else {
            return Err(Uncharged::InvalidRecord.fail());
        };
        let entry_id = self.runtime.id();
        let at = self.runtime.now();
        let entitlements = self.entitlements.clone();
        let charged = blocking::transaction(self.store.clone(), CHARGE_USAGE, move |queries| {
            if let Some(hold) = queries.agent_credit_hold(request)? {
                entitlements
                    .charge_held_model_usage(queries, entry_id, &hold, &usage)
                    .context(CHARGE_USAGE)?;
                queries.delete_agent_credit_hold(request)?;
                return Ok(true);
            }
            let Some(payer) = queries.agent_turn_payer(turn)? else {
                return Ok(false);
            };
            entitlements
                .charge_model_usage(
                    queries,
                    entry_id,
                    payer.workspace,
                    payer.starter,
                    &usage,
                    at,
                )
                .context(CHARGE_USAGE)?;
            Ok(true)
        })
        .await;
        match log_and_convert(CHARGE_USAGE, charged, Uncharged::ChargeFailed) {
            Ok(true) => Ok(()),
            Ok(false) => Err(Uncharged::UnknownTurn.fail()),
            Err(cause) => Err(cause.fail()),
        }
    }
}

/// The billing record of one answer, or `None` for an agent that Mokly credits
/// do not serve.
fn billed(usage: ModelUsage) -> Option<agent_usage::ModelUsage> {
    let agent = match usage.agent {
        Agent::Claude => ModelAgent::Claude,
        Agent::Codex => return None,
    };
    let tokens = usage.tokens;
    Some(agent_usage::ModelUsage {
        turn_id: usage.turn_id.as_str().to_owned(),
        login_id: usage.login_id,
        agent,
        model: usage.model,
        tokens: agent_usage::TokenUsage {
            input: tokens.input,
            output: tokens.output,
            cache_read: tokens.cache_read,
            cache_write: tokens.cache_write,
            cache_write_1h: tokens.cache_write_1h,
        },
        provider_usage: usage.provider_usage.map(|raw| raw.as_str().to_owned()),
        provider_tool_usage: usage.provider_tool_usage.map(|raw| raw.as_str().to_owned()),
        service_tier: usage.service_tier,
        web_searches: usage.web_searches,
        partial: usage.partial,
    })
}
