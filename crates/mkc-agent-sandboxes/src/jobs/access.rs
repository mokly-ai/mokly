//! The repository access rule of the clone, with the end cause of each refusal.

use std::result;

use mkc_domain::ids::ProjectId;
use mkc_publications::build_eligibility::{
    RepositoryAccess, RepositoryRefusal, repository_access_or_refusal,
};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Queries;

use crate::store::QueryResult;

/// Apply the repository access rule to the record's project. A refusal gives the end cause
/// that names it.
pub(super) fn apply(
    queries: &mut dyn Queries,
    project: ProjectId,
) -> QueryResult<result::Result<RepositoryAccess, SandboxEndCause>> {
    Ok(
        match repository_access_or_refusal(queries, project)
            .context("apply the repository access rule")?
        {
            Ok(access) => Ok(access),
            Err(refusal) => Err(cause(refusal)),
        },
    )
}

fn cause(refusal: RepositoryRefusal) -> SandboxEndCause {
    match refusal {
        RepositoryRefusal::NoRepository => SandboxEndCause::NoRepository,
        RepositoryRefusal::RepositoryNotSelected => SandboxEndCause::RepositoryNotSelected,
        RepositoryRefusal::InstallationMissing => SandboxEndCause::InstallationMissing,
        RepositoryRefusal::InstallationSuspended => SandboxEndCause::InstallationSuspended,
        RepositoryRefusal::InstallationDisconnected => SandboxEndCause::InstallationDisconnected,
        RepositoryRefusal::InstallationElsewhere => SandboxEndCause::InstallationElsewhere,
    }
}
