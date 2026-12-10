//! Stop work requested by the gateway when a turn has spent its Mokly credits.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_store_interface::agent_turns::TurnStopCause;
use mkc_store_interface::store::Store;
use tokio::task::spawn_blocking;
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;
use crate::api_transaction;
use crate::error::{ApiErrorResultExt, Result};

use super::stops;

/// Stop a turn before the gateway answers a refusal for spent credits.
#[cfg_attr(test, unimock::unimock(api = CreditTurnStopMock))]
#[async_trait]
pub(crate) trait CreditTurnStop: Send + Sync {
    /// Request the credits stop of the named turn.
    async fn stop_for_spent_credits(&self, turn: Uuid) -> Result<()>;
}

/// Locate the turn before taking workspace, record and turn locks for its stop.
pub(crate) struct DatabaseCreditTurnStop {
    pub(crate) store: Arc<dyn Store>,
    pub(crate) commands: Arc<dyn RunnerCommands>,
}

#[async_trait]
impl CreditTurnStop for DatabaseCreditTurnStop {
    async fn stop_for_spent_credits(&self, turn: Uuid) -> Result<()> {
        let store = self.store.clone();
        let commands = self.commands.clone();
        spawn_blocking(move || {
            let location =
                api_transaction::run(store.as_ref(), true, "locate the credits turn", |queries| {
                    Ok(queries.unended_agent_turn(turn)?)
                })?;
            let Some(location) = location.filter(|location| location.turn.stop_cause.is_none())
            else {
                return Ok(());
            };
            api_transaction::run(store.as_ref(), false, "stop the credits turn", |queries| {
                if let Some(current) = stops::lock_current(queries, location)? {
                    stops::request(
                        queries,
                        commands.as_ref(),
                        current.turn,
                        TurnStopCause::Credits,
                    )?;
                }
                Ok(())
            })
        })
        .await
        .context("join the credits stop")?
    }
}
