//! Lock and consume the code in the same transaction that replaces the link.
//!
//! The code's sandbox record must not have ended, and it must belong to the code's project and
//! branch. A link binds to the record that asked for the code.

use mkc_domain::repository::RepositoryIdentity;
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::store::Queries;
use mokly_link::limits::LINK_VERSION;
use mokly_link::wire::Branch;
use mokly_link::wire::exchange::{ExchangeRequest, Platform};
use uuid::Uuid;

use super::error::{Error, ErrorResultExt, Result};
use super::locations::{link_url, viewer_url};
use super::service::ConnectService;
use super::views::LinkGrant;

/// The link version of each stored link: `mokly-link` parses only requests of this version.
const STORED_LINK_VERSION: i32 = {
    assert!(LINK_VERSION <= i32::MAX as u32);
    LINK_VERSION as i32
};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/exchange] project workspace is missing")]
struct MissingWorkspace;

/// Inputs that stay the same on every transaction attempt.
pub(super) struct Exchange {
    pub(super) request: ExchangeRequest,
    pub(super) code_hash: String,
    pub(super) token_hash: String,
    pub(super) link_token: String,
    pub(super) link_id: Uuid,
}

impl Exchange {
    pub(super) fn run(
        &self,
        service: &ConnectService,
        queries: &mut dyn Queries,
    ) -> Result<LinkGrant> {
        let code = queries
            .connect_code(&self.code_hash)
            .context("read locked connect code")?
            .ok_or(Error::CodeRefused)?;
        let now = service.runtime.now();
        if code.used_at.is_some() || now >= code.expires_at {
            return Err(Error::CodeRefused);
        }
        let binding = queries
            .agent_sandbox_binding(code.sandbox_id)
            .context("read the sandbox record of the code")?;
        if !binding.is_some_and(|record| {
            !record.ended && record.project_id == code.project_id && record.branch == code.branch
        }) {
            return Err(Error::CodeRefused);
        }
        let project = queries
            .project(code.project_id)
            .context("read connect project")?
            .ok_or(Error::CodeRefused)?;

        let repository = &self.request.repository;
        let identity =
            RepositoryIdentity::from_parts(&repository.host, &repository.owner, &repository.name)
                .ok_or(Error::ProjectMismatch)?;
        if !project
            .repository
            .eq_ignore_ascii_case(&identity.canonical())
            || project.config_path != self.request.config_path
        {
            return Err(Error::ProjectMismatch);
        }
        if self.request.branch.as_ref().map(Branch::as_str) != Some(code.branch.as_str()) {
            return Err(Error::BranchMismatch);
        }

        let workspace = queries
            .organization(project.organization_id)
            .context("read connect workspace")?
            .ok_or_else(|| Error::internal(MissingWorkspace))?;
        let grant = LinkGrant {
            link_token: self.link_token.clone(),
            link_url: link_url(&service.api_origin)?,
            host_origin: service.app_origin.clone(),
            viewer_url: viewer_url(
                &service.app_origin,
                &workspace.slug,
                &project.slug,
                &code.branch,
            )?,
        };

        queries
            .replace_connect_link(code.sandbox_id, now)
            .context("replace earlier sandbox link")?;
        queries
            .insert_connect_link(&ConnectLink {
                id: self.link_id,
                sandbox_id: code.sandbox_id,
                project_id: code.project_id,
                branch: code.branch,
                token_hash: self.token_hash.clone(),
                link_version: STORED_LINK_VERSION,
                mokly_version: self.request.mokly_version.as_str().to_owned(),
                platform: match self.request.platform {
                    Platform::Linux => ConnectPlatform::Linux,
                    Platform::Macos => ConnectPlatform::Macos,
                },
                machine_label: self.request.machine_label.clone(),
                checkout_id: self.request.checkout_id.clone(),
                head_sha: self.request.head_sha.clone(),
                checkout_branch: self
                    .request
                    .branch
                    .as_ref()
                    .map(|branch| branch.as_str().to_owned()),
                created_at: now,
            })
            .context("store new sandbox link")?;
        if !queries
            .consume_connect_code(&self.code_hash, now)
            .context("consume connect code")?
        {
            return Err(Error::CodeRefused);
        }
        Ok(grant)
    }
}
