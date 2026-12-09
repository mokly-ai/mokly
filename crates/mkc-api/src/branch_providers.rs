//! The only E2B composition of the branch sandboxes; the sandbox worker uses the
//! provider-neutral trait of `mkc-branch-sandbox`.

use std::collections::HashMap;
use std::sync::Arc;

use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_branch_sandbox::sandbox::{BranchSandboxCapabilities, SandboxBranchProvider};
use mkc_build_sandbox::policy::denied_destinations;
use mkc_config::branch_sandboxes::BranchSandboxSettings;
use sandbox_e2b::{E2bAdapterConfig, E2bProfile, E2bSandboxBackend};

use crate::error::{ApiErrorResultExt, Result};

/// The seconds after which the provider pauses a branch sandbox whose timeout nobody renewed.
const IDLE_TIMEOUT_SECONDS: u32 = 900;

/// The provider of the branch sandboxes, selected at the application composition root.
#[unimock::unimock(api = BranchProviderFactoryMock)]
pub trait BranchProviderFactory: Send + Sync {
    /// Build the provider from the branch sandbox settings, without creating a sandbox.
    fn create(&self, settings: &BranchSandboxSettings) -> Result<Arc<dyn BranchSandboxProvider>>;
}

/// The production provider: an E2B backend of its own with the fixed HTTPS API and the
/// `branch` profile, separate from the backend of the builds.
pub struct SystemBranchProviderFactory;

impl BranchProviderFactory for SystemBranchProviderFactory {
    fn create(&self, settings: &BranchSandboxSettings) -> Result<Arc<dyn BranchSandboxProvider>> {
        let profiles = HashMap::from([(
            "branch".to_owned(),
            E2bProfile {
                template: settings.template.clone(),
                allow_public_egress: true,
                denied_destinations: denied_destinations(&[])
                    .context("branch sandbox egress policy")?,
            },
        )]);
        let adapter = E2bAdapterConfig::new(
            "e2b",
            "https://api.e2b.dev",
            settings.api_key.clone(),
            profiles,
            IDLE_TIMEOUT_SECONDS,
        )
        .context("configure branch sandbox backend")?;
        let backend =
            Arc::new(E2bSandboxBackend::new(adapter).context("construct branch sandbox backend")?);
        let capabilities = BranchSandboxCapabilities {
            lifecycle: backend.clone(),
            resumable: backend.clone(),
            files: backend.clone(),
            processes: backend,
        };
        let provider = SandboxBranchProvider::new(capabilities, settings.deployment_id.clone())
            .context("construct branch sandbox provider")?;
        Ok(Arc::new(provider))
    }
}
