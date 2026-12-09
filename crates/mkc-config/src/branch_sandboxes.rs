//! Optional all-or-none branch sandbox settings with no secret-bearing diagnostics.

use std::sync::Arc;

use crate::builds::valid_deployment_id;
use crate::settings::{Environment, Error, Result};

/// Branch sandbox settings used only at the API composition root; never serialized or logged.
pub struct BranchSandboxSettings {
    /// Worker-only E2B API credential, shared with builds.
    pub api_key: String,
    /// Released branch sandbox template ID.
    pub template: String,
    /// Deployment inventory namespace, exclusive to branch sandboxes.
    pub deployment_id: String,
    /// Concurrent provider jobs in each process, from one through sixteen.
    pub per_process: usize,
}

/// Branch sandbox configuration boundary independent of serving dependencies.
pub trait BranchSandboxConfigProvider {
    /// Require a complete GitHub group whenever branch sandboxes are enabled.
    fn load(&self, github_configured: bool) -> Result<Option<BranchSandboxSettings>>;
}

/// Validate branch sandbox settings through the shared environment seam.
pub struct BranchSandboxEnvironmentConfig {
    /// Injected environment reads.
    pub environment: Arc<dyn Environment>,
}

impl BranchSandboxConfigProvider for BranchSandboxEnvironmentConfig {
    fn load(&self, github_configured: bool) -> Result<Option<BranchSandboxSettings>> {
        let template = self.environment.get("MKC_E2B_BRANCH_TEMPLATE");
        let deployment_id = self.environment.get("MKC_E2B_BRANCH_DEPLOYMENT_ID");
        let ceiling = self.environment.get("MKC_BRANCH_SANDBOXES_PER_PROCESS");
        if template.is_none() && deployment_id.is_none() && ceiling.is_none() {
            return Ok(None);
        }
        let required = |key: &'static str, value: Option<String>| {
            value
                .filter(|value| !value.is_empty() && value.trim() == value)
                .ok_or(Error::Invalid(key))
        };
        let api_key = required("MKC_E2B_API_KEY", self.environment.get("MKC_E2B_API_KEY"))?;
        let template = required("MKC_E2B_BRANCH_TEMPLATE", template)?;
        let deployment_id = required("MKC_E2B_BRANCH_DEPLOYMENT_ID", deployment_id)?;
        if !github_configured {
            return Err(Error::Invalid("MKC_GITHUB_APP_ID"));
        }
        let builds_deployment_id = self.environment.get("MKC_E2B_DEPLOYMENT_ID");
        if !valid_deployment_id(&deployment_id)
            || builds_deployment_id.as_deref() == Some(deployment_id.as_str())
        {
            return Err(Error::Invalid("MKC_E2B_BRANCH_DEPLOYMENT_ID"));
        }
        let per_process = match ceiling {
            None => 4,
            Some(value) => match value.parse::<usize>() {
                Ok(value @ 1..=16) => value,
                _ => return Err(Error::Invalid("MKC_BRANCH_SANDBOXES_PER_PROCESS")),
            },
        };
        Ok(Some(BranchSandboxSettings {
            api_key,
            template,
            deployment_id,
            per_process,
        }))
    }
}

#[cfg(test)]
#[path = "_tests_/branch_sandboxes_tests.rs"]
mod tests;
