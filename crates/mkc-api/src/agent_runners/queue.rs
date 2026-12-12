//! Blocking store access for a runner channel's command pump.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use mkc_store_interface::error::{self, ErrorResultExt, Result};
use mkc_store_interface::store::{Callback, Queries, Store};
use tokio::task::spawn_blocking;
use uuid::Uuid;

use super::error::Error;

#[cfg_attr(test, unimock::unimock(api = CommandQueueMock))]
#[async_trait]
pub(super) trait CommandQueue: Send + Sync {
    async fn waiting(&self, sandbox: Uuid) -> Result<Vec<QueuedRunnerCommand>>;
    async fn delete(&self, sandbox: Uuid, id: i64) -> Result<()>;
}

pub(super) struct StoreCommandQueue(pub(super) Arc<dyn Store>);

#[async_trait]
impl CommandQueue for StoreCommandQueue {
    async fn waiting(&self, sandbox: Uuid) -> Result<Vec<QueuedRunnerCommand>> {
        let store = self.0.clone();
        spawn_blocking(move || {
            let mut waiting = None;
            store.read(&mut Callback(&mut |queries: &mut dyn Queries| {
                waiting = Some(queries.waiting_agent_runner_commands(sandbox)?);
                Ok(())
            }))?;
            waiting.ok_or_else(|| error::Error::internal(Error::MissingQueueResult))
        })
        .await
        .context("read runner commands on the blocking pool")?
    }

    async fn delete(&self, sandbox: Uuid, id: i64) -> Result<()> {
        let store = self.0.clone();
        spawn_blocking(move || {
            store.autocommit(&mut Callback(&mut |queries: &mut dyn Queries| {
                queries.delete_waiting_agent_runner_command(sandbox, id)
            }))
        })
        .await
        .context("delete a runner command on the blocking pool")?
    }
}
