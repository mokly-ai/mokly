//! Publication authorization on the same query snapshot as each operation.

use chrono::{DateTime, Utc};
use mkc_auth::project_access::{allows_project, can_publish, project_role};
use mkc_auth::scopes::Scope;
use mkc_domain::ids::{ProjectId, TokenId, UserId};
use mkc_domain::values::Visibility;
use mkc_store_interface::api_key::KeyOwner;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;

use crate::error::{Error, ErrorResultExt, Result};

/// Authorization behavior evaluated inside query-only transactions.
#[unimock::unimock(api = AccessPolicyMock)]
pub trait AccessPolicy: Send + Sync {
    /// Recheck a resolved API key and current publishing access.
    fn api_key(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        key: TokenId,
        at: DateTime<Utc>,
    ) -> Result<Project>;
    /// Require the publishing role and plan for the user of an active login.
    fn publish_as_user(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        user: UserId,
    ) -> Result<Project>;
    /// Require public visibility or an active inherited/direct membership.
    fn read(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        actor: Option<UserId>,
    ) -> Result<Project>;
}

/// Platform role/visibility policy; no guessed GitHub authorization.
pub struct DatabaseAccessPolicy;

impl AccessPolicy for DatabaseAccessPolicy {
    fn api_key(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        key: TokenId,
        at: DateTime<Utc>,
    ) -> Result<Project> {
        let key = queries
            .api_key(key)
            .context("read publishing API key")?
            .filter(|key| key.active_at(at))
            .ok_or(Error::Unauthorized)?;
        if !key.scopes.contains(Scope::Publish)
            || match key.owner {
                KeyOwner::Project(owner) => owner != project,
                KeyOwner::Personal(_) => !allows_project(key.project_ids.as_deref(), project),
            }
        {
            return Err(Error::Forbidden);
        }
        match key.owner {
            KeyOwner::Project(_) => publishing_project(queries, project, None),
            KeyOwner::Personal(user) => self.publish_as_user(queries, project, user),
        }
    }

    fn publish_as_user(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        user: UserId,
    ) -> Result<Project> {
        publishing_project(queries, project, Some(user))
    }

    fn read(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        actor: Option<UserId>,
    ) -> Result<Project> {
        let project = queries
            .project(project)
            .context("read catalogue project visibility")?
            .ok_or(Error::NotFound)?;
        if project.visibility == Visibility::Public {
            return Ok(project);
        }
        let actor = actor.ok_or(Error::Unauthorized)?;
        if queries
            .user(actor)
            .context("read catalogue member identity")?
            .is_none()
        {
            return Err(Error::Unauthorized);
        }
        let inherited = queries
            .members(project.organization_id)
            .context("read catalogue organization membership")?
            .iter()
            .any(|member| member.user_id == Some(actor));
        let direct = queries
            .grants(project.id)
            .context("read catalogue direct grants")?
            .iter()
            .any(|grant| grant.user_id == actor);
        if !inherited && !direct {
            return Err(Error::NotFound);
        }
        Ok(project)
    }
}

fn publishing_project(
    queries: &mut dyn Queries,
    project: ProjectId,
    user: Option<UserId>,
) -> Result<Project> {
    let project = queries
        .project(project)
        .context("read bearer project")?
        .ok_or(Error::Unauthorized)?;
    if let Some(user) = user
        && !can_publish(project_role(queries, &project, user).context("read publishing role")?)
    {
        return Err(Error::Forbidden);
    }
    let organization = queries
        .organization(project.organization_id)
        .context("read publication organization plan")?
        .ok_or(Error::Unauthorized)?;
    if !organization.plan.allows_publication(project.visibility) {
        return Err(Error::PlanRequired);
    }
    Ok(project)
}
