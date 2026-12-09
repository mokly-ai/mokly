//! Shared transactional repository access and publication plan predicates.

use std::result;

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

/// Why the repository access rule refuses a project, in the order of its checks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RepositoryRefusal {
    /// The project, or its link to a repository, is missing.
    NoRepository,
    /// No installation selects the linked repository any more.
    RepositoryNotSelected,
    /// The installation of the linked repository is missing.
    InstallationMissing,
    /// GitHub suspended the installation: it is not active.
    InstallationSuspended,
    /// The installation is not connected.
    InstallationDisconnected,
    /// The installation is bound to another workspace than the project's.
    InstallationElsewhere,
}

/// Apply the repository access rule to `project`, and give the cause of a refusal.
///
/// The rule needs the project's linked repository, which an installation still
/// selects, on an installation that is connected, not suspended and bound to
/// the project's workspace. The first check that fails gives the cause.
pub fn repository_access_or_refusal(
    queries: &mut dyn Queries,
    project: ProjectId,
) -> Result<result::Result<RepositoryAccess, RepositoryRefusal>> {
    let Some(project) = queries
        .project(project)
        .context("read repository access project")?
    else {
        return Ok(Err(RepositoryRefusal::NoRepository));
    };
    let Some(repository) = queries
        .github_project_repository(project.id)
        .context("read repository access repository")?
    else {
        return Ok(Err(RepositoryRefusal::NoRepository));
    };
    if !repository.active {
        return Ok(Err(RepositoryRefusal::RepositoryNotSelected));
    }
    let Some(installation) = queries
        .github_installation(repository.installation_id)
        .context("read repository access installation")?
    else {
        return Ok(Err(RepositoryRefusal::InstallationMissing));
    };
    let refusal = if !installation.active {
        Some(RepositoryRefusal::InstallationSuspended)
    } else if !installation.connected {
        Some(RepositoryRefusal::InstallationDisconnected)
    } else if installation.organization_id != Some(project.organization_id) {
        Some(RepositoryRefusal::InstallationElsewhere)
    } else {
        None
    };
    Ok(match refusal {
        Some(refusal) => Err(refusal),
        None => Ok(RepositoryAccess {
            project,
            repository,
            installation,
        }),
    })
}

/// Apply the repository access rule to `project`; absence means that Mokly
/// cannot use the project's repository.
pub fn repository_access(
    queries: &mut dyn Queries,
    project: ProjectId,
) -> Result<Option<RepositoryAccess>> {
    Ok(repository_access_or_refusal(queries, project)?.ok())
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
