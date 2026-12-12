//! Compose session actions and their turn service.

use std::sync::Arc;

use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_publications::locations::Locations;
use mkc_store_interface::store::Store;
use tokio::sync::Notify;

use crate::agent_runners::composition::RunnerComposition;
use crate::agent_turns::runtime::{self, TurnWorkers};
use crate::agent_turns::service::{AgentTurnService, DatabaseAgentTurns};
use crate::model_gateway::composition::ModelGateway;

use super::service::{AgentSessionsApi, AgentSessionsService};

pub(crate) struct SessionComposition {
    pub(crate) api: Arc<dyn AgentSessionsApi>,
    pub(crate) workers: Option<Arc<dyn TurnWorkers>>,
    pub(crate) sandbox_turns: Option<Arc<dyn SandboxTurns>>,
}

pub(crate) fn compose(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    entitlements: Arc<dyn Entitlements>,
    locations: Locations,
    title_wake: Arc<Notify>,
    runner: Option<&RunnerComposition>,
    gateway: Option<&ModelGateway>,
) -> SessionComposition {
    let (turns, work) = runner
        .zip(gateway)
        .map_or((None, None), |(runner, gateway)| {
            let turns: Arc<dyn AgentTurnService> = Arc::new(DatabaseAgentTurns {
                issuer: gateway.issuer.clone(),
                entitlements: entitlements.clone(),
                commands: runner.commands.clone(),
            });
            let work = runtime::compose(
                store.clone(),
                runtime.clone(),
                turns.clone(),
                runner.commands.clone(),
                runner.receipt_wake.clone(),
            );
            (Some(turns), Some(work))
        });
    let api = Arc::new(AgentSessionsService {
        store,
        runtime,
        entitlements,
        locations,
        title_wake,
        turns,
    });
    SessionComposition {
        api,
        workers: work.as_ref().map(|work| work.workers.clone()),
        sandbox_turns: work.map(|work| work.sandbox_turns),
    }
}
