//! Compose session actions and their turn service.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::store::Store;
use tokio::sync::Notify;

use crate::agent_runners::RunnerCommands;
use crate::agent_turns::service::{AgentTurnService, DatabaseAgentTurns};
use crate::model_gateway::composition::ModelGateway;

use super::service::{AgentSessionsApi, AgentSessionsService};

pub(crate) fn compose(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
    title_wake: Arc<Notify>,
    commands: Option<Arc<dyn RunnerCommands>>,
    gateway: Option<&ModelGateway>,
) -> Arc<dyn AgentSessionsApi> {
    let turns = commands.zip(gateway).map(|(commands, gateway)| {
        let turns: Arc<dyn AgentTurnService> = Arc::new(DatabaseAgentTurns {
            issuer: gateway.issuer.clone(),
            entitlements: entitlements.clone(),
            commands,
        });
        turns
    });
    Arc::new(AgentSessionsService {
        store,
        runtime,
        entitlements,
        title_wake,
        turns,
    })
}
