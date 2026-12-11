//! Config path detection on an installed repository where the caller may
//! create a project; the provider reads run after the read transaction.

use mkc_domain::ids::{RepositoryId, UserId};
use mkc_github_interface::error::Error;
use mkc_store_interface::store::Queries;

use crate::error::{ApiError, ApiErrorResultExt, Result};

use super::config_detection::detect;
use super::service::GitHubService;
use super::views::ConfigPaths;

/// The provider coordinates of one authorized repository.
struct Target {
    installation: i64,
    full_name: String,
    default_branch: String,
}

impl GitHubService {
    /// List the configurations on the head of the repository's default branch.
    /// A missing default branch is an empty complete list, and a tree past the
    /// response bound is an empty incomplete list.
    pub(super) fn list_config_paths(&self, actor: UserId, id: RepositoryId) -> Result<ConfigPaths> {
        let mut target = None;
        self.transact(true, &mut |queries| {
            target = Some(self.detection_target(queries, actor, id)?);
            Ok(())
        })?;
        let target = target.ok_or(ApiError::NotFound)?;
        let branch = match self.repositories.branch(
            target.installation,
            &target.full_name,
            &target.default_branch,
        ) {
            Err(Error::NotFound) => {
                return Ok(ConfigPaths {
                    paths: Vec::new(),
                    complete: true,
                });
            }
            branch => branch?,
        };
        match self
            .repositories
            .tree(target.installation, &target.full_name, &branch.commit.sha)
        {
            Err(Error::ResponseTooLarge) => Ok(ConfigPaths {
                paths: Vec::new(),
                complete: false,
            }),
            tree => Ok(detect(tree?)),
        }
    }

    /// Resolve an active repository of an active, connected installation that
    /// is bound to a workspace where the caller may create a project. Any other
    /// repository is `NotFound`, so a guessed ID discloses nothing.
    fn detection_target(
        &self,
        queries: &mut dyn Queries,
        actor: UserId,
        id: RepositoryId,
    ) -> Result<Target> {
        let repository = queries
            .github_repository(id)
            .context("read config-path repository")?
            .filter(|repository| repository.active)
            .ok_or(ApiError::NotFound)?;
        let installation = queries
            .github_installation(repository.installation_id)
            .context("read config-path installation")?
            .filter(|installation| installation.active && installation.connected)
            .ok_or(ApiError::NotFound)?;
        let workspace = installation.organization_id.ok_or(ApiError::NotFound)?;
        if !self
            .workspace_role(queries, actor, workspace)?
            .can_create_project()
        {
            return Err(ApiError::PermissionDenied);
        }
        Ok(Target {
            installation: installation.github_id,
            full_name: repository.full_name,
            default_branch: repository.default_branch,
        })
    }
}
