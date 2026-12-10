//! Wire the runner channel, command queue writer and replica dispatcher together.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_store_interface::store::Store;
use mkc_store_pg::runner::RunnerStores;
use tokio::sync::Notify;

use crate::connect::link::RunnerHandler;
use crate::error::{ApiErrorResultExt, Result};
use crate::secret_sealing::KeyRing;

use super::commands::{RunnerCommands, SealedRunnerCommands};
use super::diff::RunnerDiffChannels;
use super::handler::LinkRunnerHandler;
use super::queue::StoreCommandQueue;
use super::seal::{CommandSeal, KeyRingCommandSeal};
use super::wakes::RunnerWakes;

/// The runner services that share one command seal and one wake registry.
pub struct RunnerComposition {
    /// The handler for the runner channel of each held link.
    pub handler: Arc<dyn RunnerHandler>,
    /// The registry and live relay dispatcher for this replica.
    pub wakes: Arc<RunnerWakes>,
    /// The writer that queues commands in a caller's transaction.
    pub commands: Arc<dyn RunnerCommands>,
    /// Signals once a committed event is available for projection.
    pub receipt_wake: Arc<Notify>,
}

/// Build runner services with the ordered parts of `MKC_SECRET_KEYS`.
/// Return `None` when there are no keys.
pub fn compose(
    store: Arc<dyn Store>,
    runners: Arc<dyn RunnerStores>,
    key_parts: &[(String, [u8; 32])],
    runtime: Arc<dyn Runtime>,
) -> Result<Option<RunnerComposition>> {
    Ok(KeyRing::new(key_parts.iter().cloned())
        .context("initialize runner command keys")?
        .map(|keys| from_key_ring(store, runners, Arc::new(keys), runtime)))
}

pub(crate) fn from_key_ring(
    store: Arc<dyn Store>,
    runners: Arc<dyn RunnerStores>,
    keys: Arc<KeyRing>,
    runtime: Arc<dyn Runtime>,
) -> RunnerComposition {
    let wakes = Arc::new(RunnerWakes::default());
    let receipt_wake = Arc::new(Notify::new());
    let seal: Arc<dyn CommandSeal> = Arc::new(KeyRingCommandSeal::new(keys));
    RunnerComposition {
        handler: Arc::new(LinkRunnerHandler {
            stores: runners,
            queue: Arc::new(StoreCommandQueue(store)),
            seal: seal.clone(),
            wakes: wakes.clone(),
            diff_channels: Arc::new(RunnerDiffChannels::default()),
            receipt_wake: receipt_wake.clone(),
        }),
        wakes,
        commands: Arc::new(SealedRunnerCommands { seal, runtime }),
        receipt_wake,
    }
}

/// Compose a writer that seals the commands of runner channels using the same key ring.
pub(crate) fn command_writer(
    keys: Arc<KeyRing>,
    runtime: Arc<dyn Runtime>,
) -> Arc<dyn RunnerCommands> {
    Arc::new(SealedRunnerCommands {
        seal: Arc::new(KeyRingCommandSeal::new(keys)),
        runtime,
    })
}
