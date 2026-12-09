//! The branch sandbox provider over the capabilities of one sandbox backend.

use std::sync::Arc;

use async_trait::async_trait;
use sandbox_interface::{
    ProviderRef, SandboxFiles, SandboxLifecycle, SandboxProcesses, SandboxResumableLifecycle,
};

use crate::checkout::Checkout;
use crate::connect;
use crate::error::{Error, Result};
use crate::failure::Failure;
use crate::install;
use crate::lifecycle;
use crate::outcome::{
    CheckoutOutcome, InstallOutcome, InventoryEntry, ProviderState, ResumeOutcome,
};
use crate::provider::BranchSandboxProvider;
use crate::request::{CheckoutRequest, ConnectRequest, InstallRequest, SandboxRecord};

/// The sandbox capabilities that the provider uses, usually clones of one backend.
#[derive(Clone)]
pub struct BranchSandboxCapabilities {
    /// Create, create recovery, inspection, destruction and the inventory.
    pub lifecycle: Arc<dyn SandboxLifecycle>,
    /// Pause and resume.
    pub resumable: Arc<dyn SandboxResumableLifecycle>,
    /// The write of the clone token file.
    pub files: Arc<dyn SandboxFiles>,
    /// The processes of the check out, the connect start and the install.
    pub processes: Arc<dyn SandboxProcesses>,
}

/// Runs the operations against the backend's `branch` profile, which the
/// caller configures with the branch template and its egress deny list.
pub struct SandboxBranchProvider {
    sandbox: BranchSandboxCapabilities,
    deployment_id: String,
}

impl SandboxBranchProvider {
    /// Compose the provider. The deployment ID names the inventory of the
    /// branch sandboxes: 1 to 63 lowercase letters, digits or `-`.
    pub fn new(sandbox: BranchSandboxCapabilities, deployment_id: String) -> Result<Self> {
        if !(1..=63).contains(&deployment_id.len())
            || !deployment_id
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
        {
            return Err(Error::internal(Failure::Deployment));
        }
        Ok(Self {
            sandbox,
            deployment_id,
        })
    }
}

#[async_trait]
impl BranchSandboxProvider for SandboxBranchProvider {
    async fn create(&self, record: SandboxRecord) -> Result<ProviderRef> {
        let request = lifecycle::create_request(record, &self.deployment_id);
        lifecycle::create(self.sandbox.lifecycle.as_ref(), request).await
    }

    async fn check_out(
        &self,
        sandbox: ProviderRef,
        request: CheckoutRequest,
    ) -> Result<CheckoutOutcome> {
        Checkout {
            files: self.sandbox.files.as_ref(),
            processes: self.sandbox.processes.as_ref(),
            sandbox: &sandbox,
            request: &request,
        }
        .run()
        .await
    }

    async fn start_connect(&self, sandbox: ProviderRef, request: ConnectRequest) -> Result<()> {
        connect::start(self.sandbox.processes.as_ref(), &sandbox, &request).await
    }

    async fn install(
        &self,
        sandbox: ProviderRef,
        request: InstallRequest,
    ) -> Result<InstallOutcome> {
        install::install(self.sandbox.processes.as_ref(), &sandbox, &request).await
    }

    async fn resume(&self, sandbox: ProviderRef) -> Result<ResumeOutcome> {
        lifecycle::resume(self.sandbox.resumable.as_ref(), sandbox).await
    }

    async fn pause(&self, sandbox: ProviderRef) -> Result<()> {
        lifecycle::pause(self.sandbox.resumable.as_ref(), sandbox).await
    }

    async fn inspect(&self, sandbox: ProviderRef) -> Result<ProviderState> {
        lifecycle::inspect(self.sandbox.lifecycle.as_ref(), sandbox).await
    }

    async fn destroy(&self, sandbox: ProviderRef) -> Result<()> {
        lifecycle::destroy(self.sandbox.lifecycle.as_ref(), sandbox).await
    }

    async fn find(&self, record: SandboxRecord) -> Result<Option<ProviderRef>> {
        let request = lifecycle::create_request(record, &self.deployment_id);
        lifecycle::recover(self.sandbox.lifecycle.as_ref(), request).await
    }

    async fn inventory(&self) -> Result<Vec<InventoryEntry>> {
        lifecycle::inventory(self.sandbox.lifecycle.as_ref(), &self.deployment_id).await
    }
}

#[cfg(test)]
#[path = "_tests_/sandbox/mod.rs"]
mod sandbox_tests;
