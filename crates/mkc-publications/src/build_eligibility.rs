//! Shared transactional repository access and publication plan predicates.

use mkc_domain::ids::ProjectId;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;

use crate::error::{ErrorResultExt, Result};

/// Mokly's access to a project's repository, rechecked inside each
/// transaction that uses it.
pub struct RepositoryAccess {
    /// Current project and its settings.
    pub project: Project,
    /// Active bound repository.
    pub repository: Repository,
    /// Active installation owned by the project organization.
    pub installation: Installation,
}

/// Apply the repository access rule to `project`; absence means that Mokly
/// cannot use the project's repository.
///
/// The rule needs the project's linked repository, which an installation still
/// selects, on an installation that is connected, not suspended and bound to
/// the project's workspace.
pub fn repository_access(
    queries: &mut dyn Queries,
    project: ProjectId,
) -> Result<Option<RepositoryAccess>> {
    let Some(project) = queries
        .project(project)
        .context("read repository access project")?
    else {
        return Ok(None);
    };
    let Some(repository) = queries
        .github_project_repository(project.id)
        .context("read repository access repository")?
    else {
        return Ok(None);
    };
    if !repository.active {
        return Ok(None);
    }
    let Some(installation) = queries
        .github_installation(repository.installation_id)
        .context("read repository access installation")?
    else {
        return Ok(None);
    };
    if !installation.active
        || !installation.connected
        || installation.organization_id != Some(project.organization_id)
    {
        return Ok(None);
    }
    Ok(Some(RepositoryAccess {
        project,
        repository,
        installation,
    }))
}

/// Shared query policy implemented by the scheduler and worker.
pub trait BuildEligibility {
    /// Whether this deployment has the complete builds configuration.
    fn configured(&self) -> bool;

    /// Resolve current project access; absence means builds are unavailable.
    ///
    /// Builds need their configuration and the repository access rule.
    fn access(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
    ) -> Result<Option<RepositoryAccess>> {
        if !self.configured() {
            return Ok(None);
        }
        repository_access(queries, project)
    }

    /// Recheck the shared plan capability on the same transaction snapshot.
    fn publishing_allowed(&self, queries: &mut dyn Queries, project: &Project) -> Result<bool> {
        let organization = queries
            .organization(project.organization_id)
            .context("read build organization plan")?;
        Ok(organization
            .is_some_and(|organization| organization.plan.allows_publication(project.visibility)))
    }
}
