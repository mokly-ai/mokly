//! The reconciler of the provider inventory of the branch sandboxes.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_branch_sandbox::outcome::{InventoryEntry, ProviderState};
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_store_interface::agent_sandboxes::BranchSandboxState;
use mkc_store_interface::store::Store;

use crate::error::{ErrorResultExt, Result};
use crate::store::read;

/// The reconciler of the branch sandbox inventory.
#[unimock::unimock(api = SandboxReconcilerMock)]
#[async_trait]
pub trait SandboxReconciler: Send + Sync {
    /// List the provider's sandboxes of the branch deployment. Destroy each one whose record
    /// is missing or ended, or that another create operation made, and pause each one that
    /// runs while its record is paused with no job. Return the number of sandboxes destroyed.
    async fn reconcile(&self) -> Result<usize>;
}

/// The reconciler over the store and the provider.
pub struct InventoryReconciler {
    /// The store of the records.
    pub store: Arc<dyn Store>,
    /// The provider of the branch sandboxes.
    pub provider: Arc<dyn BranchSandboxProvider>,
}

/// What the reconciler did to one provider sandbox.
enum Settled {
    /// It destroyed a sandbox that no record holds.
    Destroyed,
    /// It paused a sandbox that runs while its record is paused with no job.
    Paused,
    /// It kept the sandbox.
    Kept,
}

#[async_trait]
impl SandboxReconciler for InventoryReconciler {
    async fn reconcile(&self) -> Result<usize> {
        let inventory = self
            .provider
            .inventory()
            .await
            .context("list the branch sandbox inventory")?;
        let mut destroyed = 0;
        for entry in inventory {
            let record = entry.record_id;
            match self.settle(entry).await {
                Ok(Settled::Destroyed) => destroyed += 1,
                Ok(Settled::Paused | Settled::Kept) => {}
                Err(error) => {
                    tracing::warn!(sandbox_id = ?record, ?error, "a branch sandbox was not reconciled")
                }
            }
        }
        Ok(destroyed)
    }
}

impl InventoryReconciler {
    async fn settle(&self, entry: InventoryEntry) -> Result<Settled> {
        let held = match (entry.record_id, entry.create_operation_id) {
            (Some(id), Some(operation)) => read(
                &self.store,
                "check that a record holds a branch sandbox",
                move |queries| queries.agent_sandbox_held(id, operation),
            )
            .await?
            .then_some(id),
            _ => None,
        };
        let Some(id) = held else {
            self.provider
                .destroy(entry.provider_ref)
                .await
                .context("destroy a branch sandbox that no record holds")?;
            tracing::info!(sandbox_id = ?entry.record_id, "a branch sandbox that no record holds was destroyed");
            return Ok(Settled::Destroyed);
        };
        if entry.state != ProviderState::Running {
            return Ok(Settled::Kept);
        }
        let record = read(&self.store, "read a sandbox record", move |queries| {
            queries.agent_branch_sandbox(id)
        })
        .await?;
        let paused = record.is_some_and(|record| {
            record.state == BranchSandboxState::Paused && record.job.is_none()
        });
        if !paused {
            return Ok(Settled::Kept);
        }
        self.provider
            .pause(entry.provider_ref)
            .await
            .context("pause a branch sandbox whose record is paused")?;
        tracing::info!(sandbox_id = %id, "a running branch sandbox of a paused record was paused");
        Ok(Settled::Paused)
    }
}
