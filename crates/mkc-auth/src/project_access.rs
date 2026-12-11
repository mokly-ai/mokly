//! Effective access for user credentials in a project.

use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::Role;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;

/// Compute the effective role from active inherited and direct grants.
pub fn project_role(
    queries: &mut dyn Queries,
    project: &Project,
    user: UserId,
) -> Result<Option<Role>> {
    let inherited = queries
        .members(project.organization_id)
        .context("read inherited project role")?
        .into_iter()
        .find(|member| member.user_id == Some(user))
        .map(|member| member.role.project_role());
    let direct = queries
        .grants(project.id)
        .context("read direct project role")?
        .into_iter()
        .find(|grant| grant.user_id == user)
        .map(|grant| grant.role);
    Ok(inherited.max(direct))
}

/// Whether this role can publish to a project.
pub fn can_publish(role: Option<Role>) -> bool {
    role.is_some_and(|role| role >= Role::Member)
}

/// Match an optional personal key project list.
pub fn allows_project(projects: Option<&[ProjectId]>, project: ProjectId) -> bool {
    projects.is_none_or(|projects| projects.contains(&project))
}
